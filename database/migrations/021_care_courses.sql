-- Care courses (SRS v1.0 FR-029 – FR-033, BR-006): a planned series of home visits booked upfront.
-- A course row holds the plan; every visit is an ordinary booking linked by course_id, so records,
-- payments, reminders and the double-booking constraint keep working per visit.

create table public.care_courses (
 id uuid primary key default gen_random_uuid(),
 patient_id uuid not null references public.patient_profiles(id),
 service_id uuid not null references public.services(id),
 planned_visits integer not null check(planned_visits between 2 and 12),
 weekdays smallint[] not null,
 first_start timestamptz not null,
 request_key uuid not null,
 created_at timestamptz not null default now(),
 unique(patient_id,request_key)
);
alter table public.care_courses enable row level security;
grant select on public.care_courses to authenticated;

alter table public.bookings add column course_id uuid references public.care_courses(id);
create index bookings_course on public.bookings(course_id) where course_id is not null;

-- Weekly schedule in the service timezone: the first start, then each following listed weekday at
-- the same local time. Used by the booking form preview and by the request, so both agree.
create function public.course_schedule(p_first_start timestamptz,p_weekdays integer[],p_visits integer) returns timestamptz[]
language plpgsql stable security definer set search_path='' as $$
declare tz text; days integer[]; d timestamp; result timestamptz[]:='{}';
begin
 select array_agg(distinct x order by x) into days from unnest(coalesce(p_weekdays,'{}'::integer[])) x;
 if days is null or cardinality(days) not between 1 and 3 or exists(select 1 from unnest(days) x where x not between 1 and 7) then
  raise exception 'Choose 1 to 3 weekdays';
 end if;
 if p_visits is null or p_visits not between 2 and 12 then raise exception 'Choose 2 to 12 visits'; end if;
 select timezone into tz from public.settings where id;
 d:=p_first_start at time zone tz;
 if not (extract(isodow from d)::integer=any(days)) then raise exception 'Start on one of the chosen weekdays'; end if;
 while cardinality(result)<p_visits loop
  if extract(isodow from d)::integer=any(days) then result:=result||(d at time zone tz); end if;
  d:=d+interval '1 day';
 end loop;
 if result[p_visits]>now()+interval '180 days' then raise exception 'Choose a course within 180 days'; end if;
 return result;
end; $$;

revoke all on function public.course_schedule(timestamptz,integer[],integer) from public;
grant execute on function public.course_schedule(timestamptz,integer[],integer) to authenticated;

-- The dates on which a professional cannot take this service in this area.
create function public.course_conflicts(p_provider uuid,p_service uuid,p_area text,p_starts timestamptz[]) returns timestamptz[]
language sql stable security definer set search_path='' as $$
 select coalesce(array_agg(s order by s),'{}'::timestamptz[]) from unnest(p_starts) s join public.services svc on svc.id=p_service
 where not private.eligible(p_provider,p_service,p_area,s,s+make_interval(mins=>svc.duration_minutes),
  s+make_interval(mins=>svc.duration_minutes+(select travel_buffer_minutes from public.settings where id)));
$$;

-- Verified professionals free on every date of a course.
create function public.course_candidates(p_service uuid,p_area text,p_starts timestamptz[])
returns table(id uuid,public_name text,experience_years integer,rating numeric,review_count bigint)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.experience_years,
  (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
  (select count(*) from public.reviews r where r.provider_id=p.id and r.visible)
 from public.provider_profiles p
 where p.verification='Verified' and private.account_active(p.id) and coalesce(cardinality(p_starts),0)>0
 and cardinality(public.course_conflicts(p.id,p_service,p_area,p_starts))=0
 order by p.public_name;
$$;

-- One request creates the course and every visit; a chosen professional must be free on every date.
create function public.request_course(p_service uuid,p_first_start timestamptz,p_weekdays integer[],p_visits integer,
 p_address text,p_area text,p_request_key uuid,p_provider uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; course uuid; starts timestamptz[]; s timestamptz;
 deadline timestamptz; initial public.booking_status; visit uuid;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into course from public.care_courses where patient_id=auth.uid() and request_key=p_request_key;
 if course is not null then return course; end if;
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
 insert into public.care_courses(patient_id,service_id,planned_visits,weekdays,first_start,request_key)
 values(auth.uid(),svc.id,p_visits,(select array_agg(distinct x order by x)::smallint[] from unnest(p_weekdays) x),p_first_start,p_request_key)
 returning id into course;
 foreach s in array starts loop
  insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key,course_id)
  values(auth.uid(),svc.id,p_provider,s,s+make_interval(mins=>svc.duration_minutes),
   s+make_interval(mins=>svc.duration_minutes+config.travel_buffer_minutes),trim(p_address),trim(p_area),initial,deadline,
   svc.price_minor,svc.currency,gen_random_uuid(),course)
  returning id into visit;
  insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
  values(visit,initial,p_provider,auth.uid(),case when p_provider is null then 'Course: patient asked the care team to choose' else 'Course: patient chose a professional' end);
 end loop;
 return course;
end; $$;

revoke all on function public.course_conflicts(uuid,uuid,text,timestamptz[]),public.course_candidates(uuid,text,timestamptz[]),
 public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid) from public;
grant execute on function public.course_conflicts(uuid,uuid,text,timestamptz[]),public.course_candidates(uuid,text,timestamptz[]),
 public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid) to authenticated;
