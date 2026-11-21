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

-- Course visits are decided as a whole. The single-visit functions move to the private schema
-- unchanged, and public wrappers with the same signatures refuse course visits first.
alter function public.accept_booking(uuid) set schema private;
alter function private.accept_booking(uuid) rename to accept_single_booking;
alter function public.decline_booking(uuid,text) set schema private;
alter function private.decline_booking(uuid,text) rename to decline_single_booking;
alter function public.assign_booking(uuid,uuid,text) set schema private;
alter function private.assign_booking(uuid,uuid,text) rename to assign_single_booking;
alter function public.choose_provider(uuid,uuid) set schema private;
alter function private.choose_provider(uuid,uuid) rename to choose_single_provider;
alter function public.reschedule_booking(uuid,timestamptz,text) set schema private;
alter function private.reschedule_booking(uuid,timestamptz,text) rename to reschedule_single_booking;
revoke all on function private.accept_single_booking(uuid),private.decline_single_booking(uuid,text),
 private.assign_single_booking(uuid,uuid,text),private.choose_single_provider(uuid,uuid),
 private.reschedule_single_booking(uuid,timestamptz,text) from public,authenticated;

create function private.refuse_course_visit(p_booking uuid) returns void language plpgsql stable security definer set search_path='' as $$
begin
 if exists(select 1 from public.bookings where id=p_booking and course_id is not null) then
  raise exception 'Use the course actions for this visit';
 end if;
end; $$;

create function public.accept_booking(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform private.refuse_course_visit(p_booking); perform private.accept_single_booking(p_booking); end; $$;
create function public.decline_booking(p_booking uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin perform private.refuse_course_visit(p_booking); perform private.decline_single_booking(p_booking,p_reason); end; $$;
create function public.assign_booking(p_booking uuid,p_provider uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin perform private.refuse_course_visit(p_booking); perform private.assign_single_booking(p_booking,p_provider,p_reason); end; $$;
create function public.choose_provider(p_booking uuid,p_provider uuid) returns void language plpgsql security definer set search_path='' as $$
begin perform private.refuse_course_visit(p_booking); perform private.choose_single_provider(p_booking,p_provider); end; $$;
create function public.reschedule_booking(p_booking uuid,p_start timestamptz,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.bookings where id=p_booking and course_id is not null and accepted_at is null) then
  raise exception 'Reschedule course visits after the professional accepts';
 end if;
 perform private.reschedule_single_booking(p_booking,p_start,p_reason);
end; $$;

-- Visits of a course that the administrator or patient may hand to a professional.
create function private.course_queue(p_course uuid) returns setof public.bookings language sql stable security definer set search_path='' as $$
 select * from public.bookings where course_id=p_course and starts_at>now()
 and (status in ('Pending Assignment','Reassignment Required') or (status='Requested' and accepted_at is null and respond_by<now()))
 order by starts_at;
$$;

create function public.accept_course(p_course uuid) returns void language plpgsql security definer set search_path='' as $$
declare v public.bookings; buffer integer;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 perform 1 from public.provider_profiles where id=auth.uid() for update;
 if not exists(select 1 from public.bookings where course_id=p_course and status='Requested' and accepted_at is null)
 or exists(select 1 from public.bookings where course_id=p_course and status='Requested' and accepted_at is null
  and (provider_id is distinct from auth.uid() or respond_by is null or respond_by<=now())) then
  raise exception 'Request is no longer open';
 end if;
 select travel_buffer_minutes into buffer from public.settings where id;
 for v in select * from public.bookings where course_id=p_course and status='Requested' and accepted_at is null order by starts_at for update loop
  if not private.eligible(v.provider_id,v.service_id,v.area,v.starts_at,v.ends_at,v.ends_at+make_interval(mins=>buffer),v.id) then
   raise exception 'You are no longer available for this visit';
  end if;
  begin
   update public.bookings set status='Confirmed',accepted_at=now(),respond_by=null,busy_until=ends_at+make_interval(mins=>buffer) where id=v.id;
  exception when exclusion_violation then
   raise exception 'You are no longer available for this visit';
  end;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(v.id,v.status,'Confirmed',v.provider_id,v.provider_id,auth.uid(),'Course: professional accepted');
 end loop;
 perform private.audit('course_accepted',p_course);
end; $$;

create function public.decline_course(p_course uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare v public.bookings;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 if not exists(select 1 from public.bookings where course_id=p_course and status='Requested' and accepted_at is null)
 or exists(select 1 from public.bookings where course_id=p_course and status='Requested' and accepted_at is null and provider_id is distinct from auth.uid()) then
  raise exception 'Request is no longer open';
 end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Reason is required'; end if;
 for v in select * from public.bookings where course_id=p_course and status='Requested' and accepted_at is null order by starts_at for update loop
  insert into public.booking_declines(booking_id,provider_id,reason) values(v.id,v.provider_id,trim(p_reason))
  on conflict(booking_id,provider_id) do update set reason=excluded.reason,created_at=now();
  update public.bookings set status='Pending Assignment',provider_id=null,respond_by=null where id=v.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(v.id,v.status,'Pending Assignment',v.provider_id,null,auth.uid(),'Course: declined: '||trim(p_reason));
 end loop;
 perform private.audit('course_declined',p_course);
end; $$;

-- Shared by the administrator's offer and the patient's choice: every queue visit goes to one professional.
create function private.hand_course_to(p_course uuid,p_provider uuid,p_reason text,p_unavailable text) returns void
language plpgsql security definer set search_path='' as $$
declare v public.bookings; buffer integer; deadline timestamptz;
begin
 perform 1 from public.provider_profiles where id=p_provider for update;
 if exists(select 1 from public.booking_declines d join public.bookings b on b.id=d.booking_id where b.course_id=p_course and d.provider_id=p_provider) then
  raise exception 'This professional already declined this visit';
 end if;
 select travel_buffer_minutes into buffer from public.settings where id;
 for v in select * from private.course_queue(p_course) loop
  if not private.eligible(p_provider,v.service_id,v.area,v.starts_at,v.ends_at,v.ends_at+make_interval(mins=>buffer),v.id) then
   raise exception '%',p_unavailable;
  end if;
 end loop;
 deadline:=private.decision_deadline((select min(starts_at) from private.course_queue(p_course)));
 for v in select b.* from public.bookings b where b.id in (select id from private.course_queue(p_course)) order by b.starts_at for update loop
  update public.bookings set provider_id=p_provider,status='Requested',respond_by=deadline,accepted_at=null where id=v.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(v.id,v.status,'Requested',v.provider_id,p_provider,auth.uid(),p_reason);
 end loop;
end; $$;

create function public.offer_course(p_course uuid,p_provider uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 or not exists(select 1 from private.course_queue(p_course)) then
  raise exception 'Booking must be in an assignment queue with a future time and reason';
 end if;
 perform private.hand_course_to(p_course,p_provider,'Course: offered: '||trim(p_reason),'Provider is ineligible or unavailable for this visit');
 perform private.audit('course_offered',p_course);
end; $$;

create function public.choose_course_provider(p_course uuid,p_provider uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_role('patient') or not exists(select 1 from public.care_courses where id=p_course and patient_id=auth.uid())
 or not exists(select 1 from private.course_queue(p_course)) then
  raise exception 'Request is no longer open';
 end if;
 perform private.hand_course_to(p_course,p_provider,'Course: patient chose another professional','Professional unavailable');
end; $$;

-- Cancels the course's future visits; patients keep any visit already inside the cancellation cutoff.
create function public.cancel_course(p_course uuid,p_reason text) returns integer language plpgsql security definer set search_path='' as $$
declare v public.bookings; n integer:=0; admin boolean:=private.has_role('admin'); cutoff integer;
begin
 if not (admin or (private.has_role('patient') and exists(select 1 from public.care_courses where id=p_course and patient_id=auth.uid()))) then
  raise exception 'Not permitted';
 end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Reason is required'; end if;
 select cancellation_cutoff_hours into cutoff from public.settings where id;
 for v in select * from public.bookings where course_id=p_course and starts_at>now()
  and status in ('Requested','Pending Assignment','Confirmed','Reassignment Required')
  and (admin or starts_at>=now()+make_interval(hours=>cutoff)) order by starts_at for update loop
  update public.bookings set status='Cancelled' where id=v.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(v.id,v.status,'Cancelled',v.provider_id,v.provider_id,auth.uid(),'Course: cancelled: '||trim(p_reason));
  n:=n+1;
 end loop;
 perform private.audit('course_cancelled',p_course);
 return n;
end; $$;

revoke all on function private.refuse_course_visit(uuid),private.course_queue(uuid),private.hand_course_to(uuid,uuid,text,text) from public;
revoke all on function public.accept_booking(uuid),public.decline_booking(uuid,text),public.assign_booking(uuid,uuid,text),
 public.choose_provider(uuid,uuid),public.reschedule_booking(uuid,timestamptz,text),public.accept_course(uuid),
 public.decline_course(uuid,text),public.offer_course(uuid,uuid,text),public.choose_course_provider(uuid,uuid),
 public.cancel_course(uuid,text) from public;
grant execute on function public.accept_booking(uuid),public.decline_booking(uuid,text),public.assign_booking(uuid,uuid,text),
 public.choose_provider(uuid,uuid),public.reschedule_booking(uuid,timestamptz,text),public.accept_course(uuid),
 public.decline_course(uuid,text),public.offer_course(uuid,uuid,text),public.choose_course_provider(uuid,uuid),
 public.cancel_course(uuid,text) to authenticated;
