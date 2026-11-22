-- Female or male professional choice (roadmap 1.1, beyond SRS v1.0). Professionals record their
-- gender; patients may ask for a female or male professional for a visit or a care course. One
-- rule on bookings refuses a non-matching professional on every path (request, offer, hand-over).

alter table public.provider_profiles add column gender text check(gender in ('Female','Male'));
alter table public.bookings add column gender_preference text check(gender_preference in ('Female','Male'));
alter table public.care_courses add column gender_preference text check(gender_preference in ('Female','Male'));

create function private.enforce_gender_preference() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.provider_id is not null and new.gender_preference is not null
  and (select gender from public.provider_profiles where id=new.provider_id) is distinct from new.gender_preference then
  raise exception 'This professional does not match the requested gender';
 end if;
 return new;
end; $$;
revoke all on function private.enforce_gender_preference() from public;
create trigger bookings_gender_preference before insert or update of provider_id,gender_preference on public.bookings
 for each row execute function private.enforce_gender_preference();

-- '' and null both mean "no preference"; anything other than Female or Male is refused.
create function private.gender_choice(p_gender text) returns text language plpgsql immutable set search_path='' as $$
declare g text := nullif(trim(coalesce(p_gender,'')),'');
begin
 if g is not null and g not in ('Female','Male') then raise exception 'Choose a female or male professional, or no preference'; end if;
 return g;
end; $$;
revoke all on function private.gender_choice(text) from public;

drop function public.save_provider(text,text,integer,text,text[],text,text,uuid[]);
create function public.save_provider(p_name text,p_qualifications text,p_experience integer,p_specialisation text,p_areas text[],p_bio text,p_phone text,p_services uuid[],p_gender text default null)
returns void language plpgsql security definer set search_path='' as $$
declare p public.provider_profiles;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select * into p from public.provider_profiles where id=auth.uid() for update;
 if length(trim(p_name)) not between 2 and 100 or length(trim(p_qualifications)) not between 3 and 2000 or length(p_bio)>2000 or length(p_specialisation)>200 or p_experience not between 0 and 70 or coalesce(cardinality(p_areas),0) not between 1 and 20 or p_phone !~ '^\+?[0-9 ()-]{7,25}$'
  or (p_gender is not null and p_gender not in ('Female','Male')) then raise exception 'Check professional profile fields'; end if;
 if p.verification='Suspended' then raise exception 'Contact administration to update a suspended application'; end if;
 if exists(select 1 from unnest(p_services) s where not exists(select 1 from public.services where id=s and category=p.profession and active)) then raise exception 'Service does not match your profession'; end if;
 if p.verification='Verified' then perform private.release_provider(p.id,'Professional details changed; re-verification required'); end if;
 update public.provider_profiles set public_name=trim(p_name),qualifications=p_qualifications,experience_years=p_experience,specialisation=p_specialisation,areas=p_areas,bio=p_bio,verification='Pending',gender=coalesce(p_gender,p.gender) where id=p.id;
 update public.profiles set name=trim(p_name) where id=p.id;
 insert into public.provider_contacts(provider_id,phone) values(p.id,p_phone) on conflict(provider_id) do update set phone=excluded.phone;
 delete from public.provider_services where provider_id=p.id;
 insert into public.provider_services select p.id,unnest(p_services);
 insert into public.verification_history(provider_id,status,actor,reason) values(p.id,'Pending',auth.uid(),'Provider submitted professional details');
 perform private.audit('provider_application_updated',p.id);
end; $$;
revoke all on function public.save_provider(text,text,integer,text,text[],text,text,uuid[],text) from public;
grant execute on function public.save_provider(text,text,integer,text,text[],text,text,uuid[],text) to authenticated;

drop function public.request_booking(uuid,timestamptz,text,text,uuid,uuid);
create function public.request_booking(p_service uuid,p_start timestamptz,p_address text,p_area text,p_request_key uuid,p_provider uuid default null,p_gender text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; new_id uuid; end_time timestamptz; deadline timestamptz; initial public.booking_status; wanted text;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 -- Serialise retries per patient; return the original request, never change it.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into new_id from public.bookings where patient_id=auth.uid() and request_key=p_request_key;
 if new_id is not null then return new_id; end if;
 wanted:=private.gender_choice(p_gender);
 select * into svc from public.services where id=p_service and active for share;
 if not found then raise exception 'Service unavailable'; end if;
 if p_start<=now() or p_start>now()+interval '180 days' then raise exception 'Choose a future visit within 180 days'; end if;
 if length(trim(p_address)) not between 5 and 500 or length(trim(p_area)) not between 2 and 100 then raise exception 'Invalid location'; end if;
 select * into config from public.settings where id;
 end_time:=p_start+make_interval(mins=>svc.duration_minutes);
 -- Every new request leaves time for a professional's decision (owner-confirmed minimum notice).
 deadline:=private.decision_deadline(p_start);
 if p_provider is null then
  initial:='Pending Assignment';
  deadline:=null;
 else
  if not private.eligible(p_provider,svc.id,trim(p_area),p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes)) then
   raise exception 'Professional unavailable';
  end if;
  initial:='Requested';
 end if;
 insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key,gender_preference)
 values(auth.uid(),svc.id,p_provider,p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes),trim(p_address),trim(p_area),
 initial,deadline,svc.price_minor,svc.currency,p_request_key,wanted)
 returning id into new_id;
 insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
 values(new_id,initial,p_provider,auth.uid(),case when p_provider is null then 'Patient asked the care team to choose' else 'Patient chose a professional' end);
 return new_id;
end; $$;
revoke all on function public.request_booking(uuid,timestamptz,text,text,uuid,uuid,text) from public;
grant execute on function public.request_booking(uuid,timestamptz,text,text,uuid,uuid,text) to authenticated;

drop function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer);
create function public.discover_providers(p_profession text default '',p_area text default '',p_service uuid default null,p_start timestamptz default null,p_specialisation text default '',p_max_price integer default null,p_min_rating integer default null,p_min_experience integer default null,p_gender text default null)
returns table(id uuid,public_name text,profession public.profession,qualifications text,experience_years integer,specialisation text,areas text[],bio text,demo boolean,rating numeric,review_count bigint,min_price integer,services jsonb,gender text)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.profession,p.qualifications,p.experience_years,p.specialisation,p.areas,p.bio,p.demo,
 (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
 (select count(*) from public.reviews r where r.provider_id=p.id and r.visible),
 (select min(s.price_minor) from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'price_minor',s.price_minor,'currency',s.currency,'duration_minutes',s.duration_minutes)),'[]') from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 p.gender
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
revoke all on function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer,text) from public;
grant execute on function public.discover_providers(text,text,uuid,timestamptz,text,integer,integer,integer,text) to anon,authenticated;

drop function public.course_candidates(uuid,text,timestamptz[]);
create function public.course_candidates(p_service uuid,p_area text,p_starts timestamptz[],p_gender text default null)
returns table(id uuid,public_name text,experience_years integer,rating numeric,review_count bigint)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.experience_years,
  (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
  (select count(*) from public.reviews r where r.provider_id=p.id and r.visible)
 from public.provider_profiles p
 where p.verification='Verified' and private.account_active(p.id) and coalesce(cardinality(p_starts),0)>0
 and (nullif(p_gender,'') is null or p.gender=p_gender)
 and cardinality(public.course_conflicts(p.id,p_service,p_area,p_starts))=0
 order by p.public_name;
$$;
revoke all on function public.course_candidates(uuid,text,timestamptz[],text) from public;
grant execute on function public.course_candidates(uuid,text,timestamptz[],text) to authenticated;

drop function public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid);
create function public.request_course(p_service uuid,p_first_start timestamptz,p_weekdays integer[],p_visits integer,
 p_address text,p_area text,p_request_key uuid,p_provider uuid default null,p_gender text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; course uuid; starts timestamptz[]; s timestamptz;
 deadline timestamptz; initial public.booking_status; visit uuid; wanted text;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into course from public.care_courses where patient_id=auth.uid() and request_key=p_request_key;
 if course is not null then return course; end if;
 wanted:=private.gender_choice(p_gender);
 select * into svc from public.services where id=p_service and active for share;
 if not found then raise exception 'Service unavailable'; end if;
 if length(trim(p_address)) not between 5 and 500 or length(trim(p_area)) not between 2 and 100 then raise exception 'Invalid location'; end if;
 if p_first_start<=now() then raise exception 'Choose a future visit within 180 days'; end if;
 starts:=public.course_schedule(p_first_start,p_weekdays,p_visits);
 deadline:=private.decision_deadline(p_first_start);
 select * into config from public.settings where id;
 if p_provider is null then
  initial:='Pending Assignment';
  deadline:=null;
 else
  if cardinality(public.course_conflicts(p_provider,svc.id,trim(p_area),starts))>0 then raise exception 'Professional unavailable'; end if;
  initial:='Requested';
 end if;
 insert into public.care_courses(patient_id,service_id,planned_visits,weekdays,first_start,request_key,gender_preference)
 values(auth.uid(),svc.id,p_visits,(select array_agg(distinct x order by x)::smallint[] from unnest(p_weekdays) x),p_first_start,p_request_key,wanted)
 returning id into course;
 foreach s in array starts loop
  insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key,course_id,gender_preference)
  values(auth.uid(),svc.id,p_provider,s,s+make_interval(mins=>svc.duration_minutes),
   s+make_interval(mins=>svc.duration_minutes+config.travel_buffer_minutes),trim(p_address),trim(p_area),initial,deadline,
   svc.price_minor,svc.currency,gen_random_uuid(),course,wanted)
  returning id into visit;
  insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
  values(visit,initial,p_provider,auth.uid(),case when p_provider is null then 'Course: patient asked the care team to choose' else 'Course: patient chose a professional' end);
 end loop;
 if p_provider is null then
  perform private.notify_course(course,auth.uid(),'Care course request received: your care team will find a professional','requested');
 else
  perform private.notify_course(course,p_provider,private.course_request_title(p_visits,deadline),'requested');
  perform private.notify_course(course,auth.uid(),'Care course request sent to '||(select public_name from public.provider_profiles where id=p_provider),'requested');
 end if;
 return course;
end; $$;
revoke all on function public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid,text) from public;
grant execute on function public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid,text) to authenticated;
