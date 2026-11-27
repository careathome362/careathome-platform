-- Visit safety (roadmap 1.3, beyond SRS v1.0; builds on NFR-010 and migration 023). Positions are
-- read only at Start, Finish and SOS. A missing or far position never blocks a visit or an SOS: it
-- is flagged for the administrators instead (owner's decision: flag, don't block).

alter table public.patient_profiles
 add column home_lat double precision check(home_lat between -90 and 90),
 add column home_lng double precision check(home_lng between -180 and 180),
 add column home_accuracy_m double precision check(home_accuracy_m >= 0),
 add column home_located_at timestamptz,
 add check((home_lat is null)=(home_lng is null));
alter table public.bookings
 add column visit_lat double precision check(visit_lat between -90 and 90),
 add column visit_lng double precision check(visit_lng between -180 and 180),
 add check((visit_lat is null)=(visit_lng is null));
alter table public.concern_reports
 add column sos boolean not null default false,
 add column lat double precision check(lat between -90 and 90),
 add column lng double precision check(lng between -180 and 180),
 add check((lat is null)=(lng is null));
create index concern_reports_sos_queue on public.concern_reports(sos desc,urgent desc,created_at desc);
create index concern_reports_sos_recent on public.concern_reports(booking_id,reporter,created_at desc) where sos;

create table public.visit_checks (
 booking_id uuid not null references public.bookings(id),
 kind text not null check(kind in ('start','finish')),
 checked_at timestamptz not null default now(),
 lat double precision check(lat between -90 and 90),
 lng double precision check(lng between -180 and 180),
 accuracy_m double precision check(accuracy_m >= 0),
 distance_m double precision check(distance_m >= 0),
 flag text check(flag in ('far','no_location')),
 primary key(booking_id,kind),
 check((lat is null)=(lng is null))
);
create table public.emergency_contacts (
 patient_id uuid not null references public.patient_profiles(id),
 slot integer not null check(slot between 1 and 2),
 name text not null check(length(name) between 2 and 100),
 relationship text not null default '' check(length(relationship)<=50),
 phone text not null check(phone ~ '^\+?[0-9 ()-]{7,25}$'),
 updated_at timestamptz not null default now(),
 primary key(patient_id,slot)
);
-- Read only through the functions below.
alter table public.visit_checks enable row level security;
alter table public.emergency_contacts enable row level security;
revoke all on public.visit_checks,public.emergency_contacts from public,anon,authenticated;

-- Great-circle distance in metres (haversine, mean Earth radius).
create function private.distance_m(lat1 double precision,lng1 double precision,lat2 double precision,lng2 double precision)
returns double precision language sql immutable set search_path='' as $$
 select 2*6371000*asin(least(1,sqrt(power(sin(radians(lat2-lat1)/2),2)
  +cos(radians(lat1))*cos(radians(lat2))*power(sin(radians(lng2-lng1)/2),2))));
$$;
create function private.distance_text(m double precision) returns text language sql immutable set search_path='' as $$
 select case when m>=995 then to_char(round((m/1000)::numeric,1),'FM999990.0')||' km'
  else ((round((m/10)::numeric)*10)::integer)::text||' m' end;
$$;
-- Refuses half or out-of-range positions where a position is asked for on purpose.
create function private.check_position(p_lat double precision,p_lng double precision) returns void
language plpgsql immutable set search_path='' as $$
begin
 if p_lat is null or p_lng is null or p_lat not between -90 and 90 or p_lng not between -180 and 180 then
  raise exception 'Location must be a valid position';
 end if;
end; $$;
-- Phones report accuracy in metres; anything implausible is dropped.
create function private.clean_accuracy(p_accuracy double precision) returns double precision
language sql immutable set search_path='' as $$
 select case when p_accuracy between 0 and 100000 then p_accuracy end;
$$;
revoke all on function private.distance_m(double precision,double precision,double precision,double precision),
 private.distance_text(double precision),private.check_position(double precision,double precision),
 private.clean_accuracy(double precision) from public;

-- One check per visit and kind. Never raises over the position: bad ones count as not shared.
create function private.record_check(b public.bookings,p_kind text,p_lat double precision,p_lng double precision,p_accuracy double precision)
returns void language plpgsql security definer set search_path='' as $$
declare lat double precision; lng double precision; acc double precision:=private.clean_accuracy(p_accuracy);
 d double precision; f text; title text; a record;
begin
 if p_lat between -90 and 90 and p_lng between -180 and 180 then lat:=p_lat; lng:=p_lng; else acc:=null; end if;
 if lat is not null and b.visit_lat is not null then d:=private.distance_m(b.visit_lat,b.visit_lng,lat,lng); end if;
 f:=case when lat is null then 'no_location' when d-least(coalesce(acc,0),500)>500 then 'far' end;
 insert into public.visit_checks(booking_id,kind,lat,lng,accuracy_m,distance_m,flag) values(b.id,p_kind,lat,lng,acc,d,f);
 if f is not null then
  title:='Visit '||case p_kind when 'start' then 'started' else 'finished' end
   ||case f when 'far' then ' '||private.distance_text(d)||' from the address' else ' without location' end
   ||' · '||coalesce((select public_name from public.provider_profiles where id=b.provider_id),'A professional')||' · '||b.area;
  for a in select p.id from public.profiles p where p.role='admin' and p.active loop
   perform private.notify(a.id,b.id,title,'check:'||b.id||':'||p_kind||':'||a.id);
  end loop;
 end if;
end; $$;
revoke all on function private.record_check(public.bookings,text,double precision,double precision,double precision) from public;

drop function public.start_visit(uuid);
create function public.start_visit(p_booking uuid,p_lat double precision default null,p_lng double precision default null,p_accuracy double precision default null)
returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking and provider_id=auth.uid() for update;
 if not found or b.status<>'Confirmed' or b.starts_at>now()+interval '30 minutes' then raise exception 'Visit can start within 30 minutes of its scheduled time'; end if;
 if not exists(select 1 from public.provider_profiles where id=auth.uid() and verification='Verified') then raise exception 'Verification required'; end if;
 update public.bookings set status='In Progress' where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason) values(b.id,b.status,'In Progress',b.provider_id,b.provider_id,auth.uid(),'Provider started visit');
 perform private.record_check(b,'start',p_lat,p_lng,p_accuracy);
end; $$;

drop function public.complete_visit(uuid,text,text,text,integer);
create function public.complete_visit(p_booking uuid,p_observations text,p_patient_report text,p_notes text,p_mobility integer default null,
 p_lat double precision default null,p_lng double precision default null,p_accuracy double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; result uuid;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking and provider_id=auth.uid() for update;
 if not found or b.status<>'In Progress' then raise exception 'An assigned visit must be in progress'; end if;
 insert into public.session_records(booking_id,patient_id,provider_id,service_id,visit_at,observations,patient_report,notes,mobility_minutes,author,author_name)
 values(b.id,b.patient_id,b.provider_id,b.service_id,b.starts_at,p_observations,p_patient_report,p_notes,p_mobility,auth.uid(),(select name from public.profiles where id=auth.uid())) returning id into result;
 update public.bookings set status='Completed' where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason) values(b.id,b.status,'Completed',b.provider_id,b.provider_id,auth.uid(),'Provider completed visit and entered session record');
 perform private.record_check(b,'finish',p_lat,p_lng,p_accuracy);
 return result;
end; $$;
revoke all on function public.start_visit(uuid,double precision,double precision,double precision),
 public.complete_visit(uuid,text,text,text,integer,double precision,double precision,double precision) from public;
grant execute on function public.start_visit(uuid,double precision,double precision,double precision),
 public.complete_visit(uuid,text,text,text,integer,double precision,double precision,double precision) to authenticated;

-- Checks by role: the patient sees times only; the administrator and the accepted professional see positions.
create function public.visit_checks_for(p_booking uuid)
returns table(kind text,checked_at timestamptz,lat double precision,lng double precision,accuracy_m double precision,distance_m double precision,flag text)
language plpgsql stable security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings x where x.id=p_booking;
 if not found then raise exception 'Not permitted'; end if;
 if b.patient_id=auth.uid() then
  return query select c.kind,c.checked_at,null::double precision,null::double precision,null::double precision,null::double precision,null::text
   from public.visit_checks c where c.booking_id=b.id order by c.checked_at;
 elsif private.has_role('admin') or (b.provider_id=auth.uid() and b.accepted_at is not null) then
  return query select c.kind,c.checked_at,c.lat,c.lng,c.accuracy_m,c.distance_m,c.flag
   from public.visit_checks c where c.booking_id=b.id order by c.checked_at;
 else
  raise exception 'Not permitted';
 end if;
end; $$;

-- The patient's home spot; saving it pins upcoming visits at the same address that have no pin.
create function public.save_home_location(p_lat double precision,p_lng double precision,p_accuracy double precision default null)
returns void language plpgsql security definer set search_path='' as $$
declare home text;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 perform private.check_position(p_lat,p_lng);
 update public.patient_profiles set home_lat=p_lat,home_lng=p_lng,home_accuracy_m=private.clean_accuracy(p_accuracy),home_located_at=now()
 where id=auth.uid() returning address into home;
 update public.bookings set visit_lat=p_lat,visit_lng=p_lng
 where patient_id=auth.uid() and visit_lat is null and starts_at>now() and status not in ('In Progress','Completed','Cancelled')
 and lower(trim(address))=lower(trim(home));
end; $$;
create function public.clear_home_location() returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 update public.patient_profiles set home_lat=null,home_lng=null,home_accuracy_m=null,home_located_at=null where id=auth.uid();
end; $$;

-- A new address makes the old home spot wrong, so it is cleared.
create or replace function public.update_patient_profile(p_name text,p_address text,p_area text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 if length(trim(p_name)) not between 2 and 100 or length(p_address)>500 or length(p_area)>100 then raise exception 'Invalid profile'; end if;
 update public.profiles set name=trim(p_name) where id=auth.uid();
 update public.patient_profiles set
  home_lat=case when lower(trim(address))=lower(trim(p_address)) then home_lat end,
  home_lng=case when lower(trim(address))=lower(trim(p_address)) then home_lng end,
  home_accuracy_m=case when lower(trim(address))=lower(trim(p_address)) then home_accuracy_m end,
  home_located_at=case when lower(trim(address))=lower(trim(p_address)) then home_located_at end,
  address=p_address,area=p_area,updated_at=now()
 where id=auth.uid();
end; $$;

create function public.save_emergency_contact(p_position integer,p_name text,p_relationship text,p_phone text,p_delete boolean default false)
returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 if p_position is null or p_position not between 1 and 2 then raise exception 'Add up to 2 emergency contacts'; end if;
 if coalesce(p_delete,false) then
  delete from public.emergency_contacts where patient_id=auth.uid() and slot=p_position;
  return;
 end if;
 if length(trim(coalesce(p_name,''))) not between 2 and 100 or length(trim(coalesce(p_relationship,'')))>50
  or coalesce(trim(p_phone),'') !~ '^\+?[0-9 ()-]{7,25}$' then
  raise exception 'Check the emergency contact details';
 end if;
 insert into public.emergency_contacts(patient_id,slot,name,relationship,phone)
 values(auth.uid(),p_position,trim(p_name),trim(coalesce(p_relationship,'')),trim(p_phone))
 on conflict(patient_id,slot) do update set name=excluded.name,relationship=excluded.relationship,phone=excluded.phone,updated_at=now();
end; $$;

-- The patient always; administrators and the visit's professional (only after their own SOS on it), audited.
create function public.emergency_contacts_for(p_booking uuid)
returns table(slot integer,name text,relationship text,phone text)
language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings x where x.id=p_booking;
 if not found then raise exception 'Not permitted'; end if;
 if b.patient_id=auth.uid() then
  null;
 elsif private.has_role('admin') or (b.provider_id=auth.uid() and b.accepted_at is not null and exists(
  select 1 from public.concern_reports r where r.booking_id=b.id and r.reporter=auth.uid() and r.sos)) then
  perform private.audit('emergency_contacts_viewed',b.id);
 else
  raise exception 'Not permitted';
 end if;
 return query select c.slot,c.name,c.relationship,c.phone from public.emergency_contacts c
  where c.patient_id=b.patient_id order by c.slot;
end; $$;

-- The patient's own contacts, for the profile page.
create function public.my_emergency_contacts()
returns table(slot integer,name text,relationship text,phone text)
language sql stable security definer set search_path='' as $$
 select c.slot,c.name,c.relationship,c.phone from public.emergency_contacts c
 where c.patient_id=auth.uid() and private.has_role('patient') order by c.slot;
$$;

-- SOS: an urgent safety report that reaches every administrator at once. Never blocked by the
-- position or the daily report limit; repeated presses within 10 minutes return the same alert.
create function public.raise_sos(p_booking uuid,p_lat double precision default null,p_lng double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; report uuid; lat double precision; lng double precision; who text; a record;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings x where x.id=p_booking;
 if not found or not (b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null)) then
  raise exception 'Not permitted';
 end if;
 if b.status not in ('Confirmed','In Progress','Completed') or now()<b.starts_at-interval '1 hour' or now()>b.ends_at+interval '2 hours' then
  raise exception 'SOS is available from 1 hour before to 2 hours after the visit';
 end if;
 perform pg_advisory_xact_lock(hashtextextended('sos:'||b.id||':'||auth.uid(),0));
 select r.id into report from public.concern_reports r
 where r.booking_id=b.id and r.reporter=auth.uid() and r.sos and r.created_at>now()-interval '10 minutes'
 order by r.created_at desc limit 1;
 if report is not null then return report; end if;
 if p_lat between -90 and 90 and p_lng between -180 and 180 then lat:=p_lat; lng:=p_lng; end if;
 insert into public.concern_reports(reporter,category,description,booking_id,urgent,sos,lat,lng)
 values(auth.uid(),'Safety concern','SOS alert raised during the visit',b.id,true,true,lat,lng) returning id into report;
 who:=(select p.name from public.profiles p where p.id=auth.uid());
 perform private.notify(auth.uid(),b.id,'SOS alert sent to the care team','sos:'||report||':sent');
 for a in select p.id from public.profiles p where p.role='admin' and p.active loop
  perform private.notify(a.id,b.id,'SOS: '||who||' needs help on a visit in '||b.area,'sos:'||report||':'||a.id);
 end loop;
 perform private.audit('sos_raised',report);
 return report;
end; $$;

-- SOS alerts do not use up the daily allowance of ordinary reports.
create or replace function public.report_concern(p_category text,p_description text,p_booking uuid default null,
 p_course uuid default null,p_thread uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare report uuid; t record; a record; content text:=trim(coalesce(p_description,''));
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if p_category is null or p_category not in ('Safety concern','Professional conduct','Service quality','Payment','Privacy','Inappropriate message','Other')
 or length(content) not between 10 and 2000 then
  raise exception 'Choose a category and describe the concern in 10 to 2,000 characters';
 end if;
 if num_nonnulls(p_booking,p_course,p_thread)>1 then raise exception 'Not permitted'; end if;
 if p_booking is not null and not exists(select 1 from public.bookings b where b.id=p_booking
  and (b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null))) then
  raise exception 'You can only report visits, courses or chats you are part of';
 end if;
 if p_course is not null and not exists(select 1 from public.care_courses c where c.id=p_course and (c.patient_id=auth.uid()
  or exists(select 1 from public.bookings b where b.course_id=c.id and b.provider_id=auth.uid() and b.accepted_at is not null))) then
  raise exception 'You can only report visits, courses or chats you are part of';
 end if;
 if p_thread is not null then
  select * into t from private.chat_thread(p_thread);
  if not found or (auth.uid() is distinct from t.patient_id and (t.provider_id is null or auth.uid() is distinct from t.provider_id)) then
   raise exception 'You can only report visits, courses or chats you are part of';
  end if;
 end if;
 if (select count(*) from public.concern_reports r where r.reporter=auth.uid() and not r.sos and r.created_at>now()-interval '24 hours')>=5 then
  raise exception 'You can report at most 5 concerns a day';
 end if;
 insert into public.concern_reports(reporter,category,description,booking_id,course_id,thread_id,urgent)
 values(auth.uid(),p_category,content,p_booking,p_course,p_thread,p_category='Safety concern') returning id into report;
 perform private.notify(auth.uid(),p_booking,'We received your report','concern:'||report||':received');
 if p_category='Safety concern' then
  for a in select p.id from public.profiles p where p.role='admin' and p.active loop
   perform private.notify(a.id,p_booking,'Urgent safety concern reported','concern:'||report||':urgent:'||a.id);
  end loop;
 end if;
 perform private.audit('concern_reported',report);
 return report;
end; $$;

-- Requests take an optional position for the visit; without one, the home spot is copied when the
-- visit is at the profile address.
drop function public.request_booking(uuid,timestamptz,text,text,uuid,uuid,text);
create function public.request_booking(p_service uuid,p_start timestamptz,p_address text,p_area text,p_request_key uuid,p_provider uuid default null,p_gender text default null,
 p_lat double precision default null,p_lng double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; new_id uuid; end_time timestamptz; deadline timestamptz; initial public.booking_status; wanted text;
 vlat double precision; vlng double precision;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 -- Serialise retries per patient; return the original request, never change it.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into new_id from public.bookings where patient_id=auth.uid() and request_key=p_request_key;
 if new_id is not null then return new_id; end if;
 wanted:=private.gender_choice(p_gender);
 if p_lat is not null or p_lng is not null then
  perform private.check_position(p_lat,p_lng);
  vlat:=p_lat; vlng:=p_lng;
 else
  select pp.home_lat,pp.home_lng into vlat,vlng from public.patient_profiles pp
  where pp.id=auth.uid() and lower(trim(pp.address))=lower(trim(p_address));
 end if;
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
 insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key,gender_preference,visit_lat,visit_lng)
 values(auth.uid(),svc.id,p_provider,p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes),trim(p_address),trim(p_area),
 initial,deadline,svc.price_minor,svc.currency,p_request_key,wanted,vlat,vlng)
 returning id into new_id;
 insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
 values(new_id,initial,p_provider,auth.uid(),case when p_provider is null then 'Patient asked the care team to choose' else 'Patient chose a professional' end);
 return new_id;
end; $$;

drop function public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid,text);
create function public.request_course(p_service uuid,p_first_start timestamptz,p_weekdays integer[],p_visits integer,
 p_address text,p_area text,p_request_key uuid,p_provider uuid default null,p_gender text default null,
 p_lat double precision default null,p_lng double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; course uuid; starts timestamptz[]; s timestamptz;
 deadline timestamptz; initial public.booking_status; visit uuid; wanted text; vlat double precision; vlng double precision;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into course from public.care_courses where patient_id=auth.uid() and request_key=p_request_key;
 if course is not null then return course; end if;
 wanted:=private.gender_choice(p_gender);
 if p_lat is not null or p_lng is not null then
  perform private.check_position(p_lat,p_lng);
  vlat:=p_lat; vlng:=p_lng;
 else
  select pp.home_lat,pp.home_lng into vlat,vlng from public.patient_profiles pp
  where pp.id=auth.uid() and lower(trim(pp.address))=lower(trim(p_address));
 end if;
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
  insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key,course_id,gender_preference,visit_lat,visit_lng)
  values(auth.uid(),svc.id,p_provider,s,s+make_interval(mins=>svc.duration_minutes),
   s+make_interval(mins=>svc.duration_minutes+config.travel_buffer_minutes),trim(p_address),trim(p_area),initial,deadline,
   svc.price_minor,svc.currency,gen_random_uuid(),course,wanted,vlat,vlng)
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

revoke all on function public.visit_checks_for(uuid),public.save_home_location(double precision,double precision,double precision),
 public.clear_home_location(),public.save_emergency_contact(integer,text,text,text,boolean),public.emergency_contacts_for(uuid),
 public.my_emergency_contacts(),public.raise_sos(uuid,double precision,double precision),
 public.request_booking(uuid,timestamptz,text,text,uuid,uuid,text,double precision,double precision),
 public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid,text,double precision,double precision) from public;
grant execute on function public.visit_checks_for(uuid),public.save_home_location(double precision,double precision,double precision),
 public.clear_home_location(),public.save_emergency_contact(integer,text,text,text,boolean),public.emergency_contacts_for(uuid),
 public.my_emergency_contacts(),public.raise_sos(uuid,double precision,double precision),
 public.request_booking(uuid,timestamptz,text,text,uuid,uuid,text,double precision,double precision),
 public.request_course(uuid,timestamptz,integer[],integer,text,text,uuid,uuid,text,double precision,double precision) to authenticated;
