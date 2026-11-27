-- SRS v1.0 gaps: the "Resubmission Required" verification decision (FR-011, FR-013) and an
-- experience filter for professional search (FR-017).
alter type public.verification_status add value if not exists 'Resubmission Required' after 'Rejected';

-- Same as 003, plus: Pending -> Resubmission Required, and Resubmission Required -> Rejected.
-- A professional asked to resubmit returns to Pending by saving the profile or uploading a document.
create or replace function public.verify_provider(p_provider uuid,p_status public.verification_status,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare p public.provider_profiles;
begin
 if not private.admin_allowed() then raise exception 'Administrator verification required'; end if;
 select * into p from public.provider_profiles where id=p_provider for update;
 if not found or length(trim(p_reason)) not between 3 and 500 then raise exception 'A decision reason is required'; end if;
 if not ((p.verification='Pending' and p_status in ('Verified','Rejected','Resubmission Required'))
  or (p.verification='Resubmission Required' and p_status='Rejected')
  or (p.verification='Verified' and p_status='Suspended') or (p.verification='Suspended' and p_status='Verified')) then
  raise exception 'Invalid verification transition';
 end if;
 if p_status='Verified' and (length(p.qualifications)<3 or cardinality(p.areas)=0 or not private.account_active(p.id) or not exists(select 1 from public.credentials where provider_id=p.id and expires_on>=current_date) or not exists(select 1 from public.provider_services where provider_id=p.id)) then raise exception 'Complete profile, eligible service and current credential required'; end if;
 update public.provider_profiles set verification=p_status where id=p.id;
 if p_status='Verified' then update public.credentials set reviewed_at=now(),reviewer=auth.uid() where provider_id=p.id and expires_on>=current_date; end if;
 insert into public.verification_history(provider_id,status,actor,reason) values(p.id,p_status,auth.uid(),p_reason);
 if p_status='Suspended' then perform private.release_provider(p.id,p_reason); end if;
 perform private.audit('provider_'||replace(lower(p_status::text),' ','_'),p.id);
 perform private.notify(p.id,null,'Application update: '||p_status,'verification:'||gen_random_uuid());
end; $$;

create or replace function public.register_credential(p_path text,p_expiry date,p_label text) returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 if split_part(p_path,'/',1)<>auth.uid()::text or p_expiry<current_date or length(p_label) not between 3 and 100 or not exists(select 1 from storage.objects where bucket_id='credentials' and name=p_path and owner_id=auth.uid()::text) then raise exception 'Invalid credential'; end if;
 insert into public.credentials(provider_id,object_path,expires_on,label) values(auth.uid(),p_path,p_expiry,p_label) returning id into result;
 perform private.audit('credential_submitted',result);
 if (select verification from public.provider_profiles where id=auth.uid())='Resubmission Required' then
  update public.provider_profiles set verification='Pending' where id=auth.uid();
  insert into public.verification_history(provider_id,status,actor,reason) values(auth.uid(),'Pending',auth.uid(),'Professional uploaded a new document');
 end if;
 return result;
end; $$;

drop function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer);
create function public.discover_providers(p_profession text default '',p_area text default '',p_service uuid default null,p_start timestamptz default null,p_specialisation text default '',p_max_price integer default null,p_min_rating integer default null,p_min_experience integer default null)
returns table(id uuid,public_name text,profession public.profession,qualifications text,experience_years integer,specialisation text,areas text[],bio text,demo boolean,rating numeric,review_count bigint,min_price integer,services jsonb)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.profession,p.qualifications,p.experience_years,p.specialisation,p.areas,p.bio,p.demo,
 (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
 (select count(*) from public.reviews r where r.provider_id=p.id and r.visible),
 (select min(s.price_minor) from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'price_minor',s.price_minor,'currency',s.currency,'duration_minutes',s.duration_minutes)),'[]') from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active)
 from public.provider_profiles p where p.verification='Verified' and private.account_active(p.id)
 and (p_profession='' or p.profession::text=p_profession)
 and (p_area='' or exists(select 1 from unnest(p.areas) a where lower(a) like '%'||lower(p_area)||'%'))
 and (p_specialisation='' or p.specialisation ilike '%'||p_specialisation||'%')
 and (p_service is null or exists(select 1 from public.provider_services where provider_id=p.id and service_id=p_service))
 and (p_max_price is null or exists(select 1 from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active and s.price_minor<=p_max_price))
 and (p_min_rating is null or (select avg(r.rating) from public.reviews r where r.provider_id=p.id and r.visible)>=p_min_rating)
 and (p_min_experience is null or p.experience_years>=p_min_experience)
 and (p_start is null or exists(select 1 from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and (p_service is null or s.id=p_service) and private.eligible(p.id,s.id,case when p_area='' then p.areas[1] else p_area end,p_start,p_start+make_interval(mins=>s.duration_minutes),p_start+make_interval(mins=>s.duration_minutes+(select travel_buffer_minutes from public.settings where id)))))
 order by p.public_name;
$$;
revoke all on function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer) from public;
grant execute on function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer) to anon,authenticated;
