-- Official verification (roadmap 1.2, beyond SRS v1.0; deepens FR-009 – FR-014). Each profession has a
-- checklist of typed documents reviewed one by one, plus CNIC and council registration details checked
-- by an administrator. Being offered for visits needs an accepted, current copy of every item.

alter table public.credentials
 add column kind text not null default 'other'
  check(kind in ('cnic_front','cnic_back','police_certificate','pnmc_licence','degree','ahpc_certificate','other')),
 add column issued_on date,
 add column review_status text not null default 'Waiting' check(review_status in ('Waiting','Accepted','Needs new copy')),
 add column review_note text check(review_note is null or length(review_note) between 3 and 500),
 alter column expires_on drop not null;
-- Documents reviewed under the old single-credential rule stay accepted, as "other" documents.
update public.credentials set review_status='Accepted' where reviewed_at is not null;
create index credentials_provider_kind on public.credentials(provider_id,kind,created_at desc);

create table public.provider_registration (
 provider_id uuid primary key references public.provider_profiles(id),
 cnic text not null unique check(cnic ~ '^[0-9]{5}-[0-9]{7}-[0-9]$'),
 council text not null check(council in ('PNMC','AHPC')),
 registration_number text not null check(length(registration_number) between 3 and 40 and registration_number ~ '^[A-Za-z0-9/ -]+$'),
 number_checked_at timestamptz, number_checked_by uuid references public.profiles(id),
 cnic_checked_at timestamptz, cnic_checked_by uuid references public.profiles(id),
 updated_at timestamptz not null default now()
);
alter table public.provider_registration enable row level security;
revoke all on public.provider_registration from public,anon,authenticated;

-- Today's date where the service runs (Karachi by default).
create function private.today() returns date language sql stable security definer set search_path='' as $$
 select (now() at time zone (select timezone from public.settings where id))::date;
$$;
create function private.required_kinds(p_profession public.profession) returns text[] language sql immutable set search_path='' as $$
 select case p_profession
  when 'nurse' then array['cnic_front','cnic_back','police_certificate','pnmc_licence']
  else array['cnic_front','cnic_back','police_certificate','degree','ahpc_certificate'] end;
$$;
create function private.kind_label(p_kind text) returns text language sql immutable set search_path='' as $$
 select case p_kind when 'cnic_front' then 'CNIC (front)' when 'cnic_back' then 'CNIC (back)'
  when 'police_certificate' then 'police certificate' when 'pnmc_licence' then 'PNMC licence'
  when 'degree' then 'degree' when 'ahpc_certificate' then 'AHPC registration certificate' else 'document' end;
$$;
-- Every required item has an accepted copy valid on p_on, and both registration details are checked.
create function private.documents_complete(p_provider uuid,p_on date) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provider_profiles p join public.provider_registration r on r.provider_id=p.id
  where p.id=p_provider and r.number_checked_at is not null and r.cnic_checked_at is not null
  and not exists(select 1 from unnest(private.required_kinds(p.profession)) k(kind)
   where not exists(select 1 from public.credentials c where c.provider_id=p.id and c.kind=k.kind
    and c.review_status='Accepted' and (c.expires_on is null or c.expires_on>=p_on))));
$$;
revoke all on function private.today(),private.required_kinds(public.profession),private.kind_label(text),
 private.documents_complete(uuid,date) from public;

-- A typed upload. The date asked for depends on the item; the file must already be in private storage.
create function public.register_document(p_path text,p_kind text,p_expiry date default null,p_issued date default null,p_label text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare prof public.profession; result uuid; expiry date; label text; today date:=private.today();
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select profession into prof from public.provider_profiles where id=auth.uid();
 if p_kind is null or (p_kind<>'other' and not p_kind=any(private.required_kinds(prof))) then raise exception 'Choose the document type'; end if;
 label:=coalesce(nullif(trim(p_label),''),initcap(private.kind_label(p_kind)));
 if split_part(p_path,'/',1)<>auth.uid()::text or length(label) not between 3 and 100
  or not exists(select 1 from storage.objects where bucket_id='credentials' and name=p_path and owner_id=auth.uid()::text) then
  raise exception 'Invalid credential';
 end if;
 if p_kind='police_certificate' then
  if p_issued is null or p_issued>today or p_issued<(today-interval '12 months')::date then
   raise exception 'A police certificate must be issued within the last 12 months';
  end if;
  expiry:=(p_issued+interval '12 months')::date;
 elsif p_kind='pnmc_licence' and p_expiry is null then
  raise exception 'Enter the expiry date printed on the document';
 elsif p_kind='degree' then
  expiry:=null;
 else
  expiry:=p_expiry; -- a CNIC without an expiry is a lifetime CNIC
 end if;
 if expiry is not null and expiry<today then raise exception 'Invalid credential'; end if;
 insert into public.credentials(provider_id,object_path,expires_on,label,kind,issued_on,review_status)
 values(auth.uid(),p_path,expiry,label,p_kind,case when p_kind='police_certificate' then p_issued end,'Waiting') returning id into result;
 perform private.audit('document_submitted',result);
 if (select verification from public.provider_profiles where id=auth.uid())='Resubmission Required' then
  update public.provider_profiles set verification='Pending' where id=auth.uid();
  insert into public.verification_history(provider_id,status,actor,reason) values(auth.uid(),'Pending',auth.uid(),'Professional uploaded a new document');
 end if;
 return result;
end; $$;
-- Older callers upload "other" supporting documents.
create or replace function public.register_credential(p_path text,p_expiry date,p_label text) returns uuid
language sql security definer set search_path='' as $$
 select public.register_document(p_path,'other',p_expiry,null,p_label);
$$;

create function public.review_document(p_credential uuid,p_accept boolean,p_note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare c public.credentials;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select * into c from public.credentials where id=p_credential for update;
 if not found then raise exception 'Invalid credential'; end if;
 if not coalesce(p_accept,false) and length(trim(coalesce(p_note,''))) not between 3 and 500 then
  raise exception 'A note is required when asking for a new copy';
 end if;
 update public.credentials set review_status=case when p_accept then 'Accepted' else 'Needs new copy' end,
  review_note=case when p_accept then null else trim(p_note) end,reviewed_at=now(),reviewer=auth.uid()
 where id=c.id;
 perform private.audit('document_reviewed',c.id);
 if not p_accept then
  perform private.notify(c.provider_id,null,'Please upload a new copy of your '||private.kind_label(c.kind)||': '||trim(p_note),
   'document:'||c.id||':'||gen_random_uuid());
 end if;
end; $$;

-- One row per required item, with the status the professional and administrators see.
create function public.verification_checklist(p_provider uuid)
returns table(kind text,status text,credential_id uuid,expires_on date,note text,uploaded_at timestamptz,renewal_waiting boolean)
language plpgsql stable security definer set search_path='' as $$
declare prof public.profession; today date:=private.today();
begin
 if not (auth.uid()=p_provider and private.has_role('provider')) and not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select p.profession into prof from public.provider_profiles p where p.id=p_provider;
 if not found then raise exception 'Not permitted'; end if;
 return query
 select k.kind,
  case when v.id is not null then case when v.expires_on is not null and v.expires_on<=today+30 then 'Expiring soon' else 'Accepted' end
   when l.id is null then 'Missing'
   when l.review_status='Waiting' then 'Waiting for review'
   when l.review_status='Needs new copy' then 'Needs a new copy'
   else 'Expired' end,
  l.id,coalesce(v.expires_on,l.expires_on),
  case when v.id is null and l.review_status='Needs new copy' then l.review_note end,
  l.created_at,
  (v.id is not null and l.review_status='Waiting' and l.id<>v.id)
 from unnest(private.required_kinds(prof)) with ordinality k(kind,n)
 left join lateral (select c.* from public.credentials c where c.provider_id=p_provider and c.kind=k.kind
  order by c.created_at desc limit 1) l on true
 left join lateral (select c.* from public.credentials c where c.provider_id=p_provider and c.kind=k.kind
  and c.review_status='Accepted' and (c.expires_on is null or c.expires_on>=today)
  order by c.expires_on desc nulls first limit 1) v on true
 order by k.n;
end; $$;

create function public.save_registration(p_cnic text,p_number text) returns void language plpgsql security definer set search_path='' as $$
declare digits text:=regexp_replace(coalesce(p_cnic,''),'[^0-9]','','g'); v_cnic text; num text:=trim(coalesce(p_number,''));
 prof public.profession; r public.provider_registration; cnic_changed boolean; num_changed boolean; who text; a record;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 if coalesce(p_cnic,'') !~ '^[0-9 -]+$' or length(digits)<>13 then raise exception 'Enter a 13-digit CNIC number'; end if;
 if length(num) not between 3 and 40 or num !~ '^[A-Za-z0-9/ -]+$' then raise exception 'Enter your council registration number'; end if;
 v_cnic:=substr(digits,1,5)||'-'||substr(digits,6,7)||'-'||substr(digits,13,1);
 if exists(select 1 from public.provider_registration x where x.cnic=v_cnic and x.provider_id<>auth.uid()) then
  raise exception 'This CNIC is already registered to another professional';
 end if;
 select profession,public_name into prof,who from public.provider_profiles where id=auth.uid();
 select * into r from public.provider_registration where provider_id=auth.uid() for update;
 if not found then
  insert into public.provider_registration(provider_id,cnic,council,registration_number)
  values(auth.uid(),v_cnic,case prof when 'nurse' then 'PNMC' else 'AHPC' end,num);
  return;
 end if;
 cnic_changed:=r.cnic is distinct from v_cnic; num_changed:=r.registration_number is distinct from num;
 update public.provider_registration set cnic=v_cnic,registration_number=num,
  council=case prof when 'nurse' then 'PNMC' else 'AHPC' end,
  cnic_checked_at=case when cnic_changed then null else r.cnic_checked_at end,
  cnic_checked_by=case when cnic_changed then null else r.cnic_checked_by end,
  number_checked_at=case when num_changed then null else r.number_checked_at end,
  number_checked_by=case when num_changed then null else r.number_checked_by end,
  updated_at=now()
 where provider_id=auth.uid();
 if (cnic_changed and r.cnic_checked_at is not null) or (num_changed and r.number_checked_at is not null) then
  for a in select p.id from public.profiles p where p.role='admin' and p.active loop
   perform private.notify(a.id,null,who||' changed their '||case when cnic_changed and num_changed then 'CNIC and registration numbers'
    when num_changed then 'registration number' else 'CNIC number' end||'; check it again','registration:'||auth.uid()||':'||gen_random_uuid());
  end loop;
 end if;
end; $$;

-- The professional's own view: the CNIC masked, the ticks as yes/no.
create function public.my_registration()
returns table(cnic_masked text,council text,registration_number text,number_checked boolean,cnic_checked boolean)
language sql stable security definer set search_path='' as $$
 select '•••••-•••'||substr(r.cnic,10,4)||'-'||substr(r.cnic,15,1),r.council,r.registration_number,
  r.number_checked_at is not null,r.cnic_checked_at is not null
 from public.provider_registration r where r.provider_id=auth.uid() and private.has_role('provider');
$$;

create function public.registration_for(p_provider uuid)
returns table(cnic text,council text,registration_number text,number_checked_at timestamptz,cnic_checked_at timestamptz)
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 perform private.audit('registration_viewed',p_provider);
 return query select r.cnic,r.council,r.registration_number,r.number_checked_at,r.cnic_checked_at
  from public.provider_registration r where r.provider_id=p_provider;
end; $$;

create function public.check_registration(p_provider uuid,p_item text,p_checked boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() or p_item not in ('number','cnic') then raise exception 'Not permitted'; end if;
 if p_item='number' then
  update public.provider_registration set number_checked_at=case when p_checked then now() end,
   number_checked_by=case when p_checked then auth.uid() end where provider_id=p_provider;
 else
  update public.provider_registration set cnic_checked_at=case when p_checked then now() end,
   cnic_checked_by=case when p_checked then auth.uid() end where provider_id=p_provider;
 end if;
 if not found then raise exception 'Not permitted'; end if;
 perform private.audit('registration_checked',p_provider);
end; $$;

-- Daily job: 30- and 7-day reminders and expiry notices, once per document and stage. A missed day
-- sends only the most urgent stage. Only for verified professionals; Karachi dates.
create function private.verification_reminders() returns integer language plpgsql security definer set search_path='' as $$
declare r record; a record; stage text; title text; n integer:=0; today date:=private.today();
begin
 for r in
  select p.id as provider,p.public_name,k.kind,c.id as doc,c.expires_on
  from public.provider_profiles p
  cross join lateral unnest(private.required_kinds(p.profession)) k(kind)
  cross join lateral (select x.id,x.expires_on from public.credentials x where x.provider_id=p.id and x.kind=k.kind
   and x.review_status='Accepted' order by x.expires_on desc nulls first limit 1) c
  where p.verification='Verified' and private.account_active(p.id) and c.expires_on is not null
 loop
  stage:=case when r.expires_on<today then 'expired' when r.expires_on<=today+7 then '7' when r.expires_on<=today+30 then '30' end;
  continue when stage is null;
  continue when exists(select 1 from public.notifications where event_key='expiry:'||r.doc||':'||stage);
  -- A later stage covers the earlier ones.
  continue when stage='30' and exists(select 1 from public.notifications where event_key in ('expiry:'||r.doc||':7','expiry:'||r.doc||':expired'));
  continue when stage='7' and exists(select 1 from public.notifications where event_key='expiry:'||r.doc||':expired');
  title:=case when stage='expired'
   then 'Your '||private.kind_label(r.kind)||' has expired. Upload a new one to receive new visits again.'
   else 'Your '||private.kind_label(r.kind)||' expires on '||to_char(r.expires_on,'FMDD Mon YYYY')||'. Upload a new one to keep receiving new visits.' end;
  perform private.notify(r.provider,null,title,'expiry:'||r.doc||':'||stage);
  n:=n+1;
  if stage='expired' then
   for a in select p.id from public.profiles p where p.role='admin' and p.active loop
    perform private.notify(a.id,null,r.public_name||'''s '||private.kind_label(r.kind)||' has expired','expiry:'||r.doc||':expired:'||a.id);
   end loop;
  end if;
 end loop;
 return n;
end; $$;
revoke all on function private.verification_reminders() from public,anon,authenticated;
grant execute on function private.verification_reminders() to careathome_auth;

-- Being offered for visits now needs the full checklist valid on the visit date (switchable as before).
create or replace function private.eligible(p_provider uuid,p_service uuid,p_area text,p_start timestamptz,p_end timestamptz,p_busy timestamptz,p_except uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provider_profiles p join public.services s on s.id=p_service
 where p.id=p_provider and p.verification='Verified' and private.account_active(p.id) and s.active and p.profession=s.category
 and exists(select 1 from unnest(p.areas) a where lower(trim(a))=lower(trim(p_area)))
 and exists(select 1 from public.provider_services ps where ps.provider_id=p.id and ps.service_id=s.id)
 and (not (select enforce_credential_expiry from public.settings where id) or private.documents_complete(p.id,(p_end at time zone (select timezone from public.settings where id))::date))
 and exists(select 1 from public.availability a where a.provider_id=p.id and a.starts_at<=p_start and a.ends_at>=p_end)
 and not exists(select 1 from public.time_off t where t.provider_id=p.id and tstzrange(t.starts_at,t.ends_at,'[)')&&tstzrange(p_start,p_busy,'[)'))
 and not exists(select 1 from public.bookings b where b.provider_id=p.id and b.id is distinct from p_except and b.status in ('Confirmed','In Progress') and tstzrange(b.starts_at,b.busy_until,'[)')&&tstzrange(p_start,p_busy,'[)')));
$$;

-- Same as 020, with approval gated on the checklist instead of any current credential.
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
 if p_status='Verified' and (length(p.qualifications)<3 or cardinality(p.areas)=0 or not private.account_active(p.id)
  or not private.documents_complete(p.id,private.today()) or not exists(select 1 from public.provider_services where provider_id=p.id)) then
  raise exception 'Complete profile, service, accepted documents and registration checks required';
 end if;
 update public.provider_profiles set verification=p_status where id=p.id;
 insert into public.verification_history(provider_id,status,actor,reason) values(p.id,p_status,auth.uid(),p_reason);
 if p_status='Suspended' then perform private.release_provider(p.id,p_reason); end if;
 perform private.audit('provider_'||replace(lower(p_status::text),' ','_'),p.id);
 perform private.notify(p.id,null,'Application update: '||p_status,'verification:'||gen_random_uuid());
end; $$;

-- Search also says whether the checklist is complete, for the "ID, police certificate and licence checked" badge.
drop function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer,text);
create function public.discover_providers(p_profession text default '',p_area text default '',p_service uuid default null,p_start timestamptz default null,p_specialisation text default '',p_max_price integer default null,p_min_rating integer default null,p_min_experience integer default null,p_gender text default null)
returns table(id uuid,public_name text,profession public.profession,qualifications text,experience_years integer,specialisation text,areas text[],bio text,demo boolean,rating numeric,review_count bigint,min_price integer,services jsonb,gender text,documents_checked boolean)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.profession,p.qualifications,p.experience_years,p.specialisation,p.areas,p.bio,p.demo,
 (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
 (select count(*) from public.reviews r where r.provider_id=p.id and r.visible),
 (select min(s.price_minor) from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'price_minor',s.price_minor,'currency',s.currency,'duration_minutes',s.duration_minutes)),'[]') from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 p.gender,
 private.documents_complete(p.id,private.today())
 from public.provider_profiles p where p.verification='Verified' and private.account_active(p.id)
 and (p_profession='' or p.profession::text=p_profession)
 and (p_area='' or exists(select 1 from unnest(p.areas) a where lower(a) like '%'||lower(p_area)||'%'))
 and (p_specialisation='' or p.specialisation ilike '%'||p_specialisation||'%')
 and (p_service is null or exists(select 1 from public.provider_services where provider_id=p.id and service_id=p_service))
 and (p_max_price is null or exists(select 1 from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active and s.price_minor<=p_max_price))
 and (p_min_rating is null or (select avg(r.rating) from public.reviews r where r.provider_id=p.id and r.visible)>=p_min_rating)
 and (p_min_experience is null or p.experience_years>=p_min_experience)
 and (nullif(p_gender,'') is null or p.gender=p_gender)
 and (p_start is null or exists(select 1 from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and (p_service is null or s.id=p_service) and private.eligible(p.id,s.id,case when p_area='' then p.areas[1] else p_area end,p_start,p_start+make_interval(mins=>s.duration_minutes),p_start+make_interval(mins=>s.duration_minutes+(select travel_buffer_minutes from public.settings where id)))))
 order by p.public_name;
$$;

revoke all on function public.register_document(text,text,date,date,text),public.review_document(uuid,boolean,text),
 public.verification_checklist(uuid),public.save_registration(text,text),public.my_registration(),
 public.registration_for(uuid),public.check_registration(uuid,text,boolean),
 public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer,text) from public;
grant execute on function public.register_document(text,text,date,date,text),public.review_document(uuid,boolean,text),
 public.verification_checklist(uuid),public.save_registration(text,text),public.my_registration(),
 public.registration_for(uuid),public.check_registration(uuid,text,boolean) to authenticated;
grant execute on function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer,text) to anon,authenticated;

-- Professionals verified under the old rule are told what to upload; their status is unchanged.
insert into public.notifications(user_id,title,body,event_key)
select p.id,'New verification checklist: upload your CNIC, police certificate and licence documents to keep receiving new visits',
 'Open your workspace for the latest visit information.','checklist:'||p.id
from public.provider_profiles p where p.verification='Verified' and not private.documents_complete(p.id,private.today());
