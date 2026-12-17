-- Live visit tracking (B4, approved by the supervisor on 17/12/2026).
-- A professional taps "I'm on the way" for a confirmed visit; while that page is open their phone
-- shares its position, and the patient sees it on a map with an arrival estimate.
-- Privacy by design: only the LATEST position is kept (no trail), it lives in the private schema,
-- and the whole row is deleted when the visit starts, is cancelled, changes professional,
-- the professional stops sharing, or the trip is older than the visit window.
create table private.visit_trips(
 booking_id uuid primary key references public.bookings(id) on delete cascade,
 provider_id uuid not null references public.profiles(id) on delete cascade,
 started_at timestamptz not null default now(),
 lat double precision check(lat between -90 and 90),
 lng double precision check(lng between -180 and 180),
 accuracy_m double precision check(accuracy_m between 0 and 100000),
 located_at timestamptz,
 check((lat is null)=(lng is null))
);
alter table private.visit_trips enable row level security;
revoke all on private.visit_trips from public;

-- A trip may start up to 3 hours before the visit, and counts as over 2 hours after the start time.
create function private.trip_window(b public.bookings) returns boolean
language sql stable set search_path='' as $$
 select b.status='Confirmed' and b.accepted_at is not null
  and now() between b.starts_at-interval '3 hours' and b.starts_at+interval '2 hours';
$$;
revoke all on function private.trip_window(public.bookings) from public;

create function public.start_trip(p_booking uuid,p_lat double precision default null,p_lng double precision default null,p_accuracy double precision default null)
returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; ok boolean:=p_lat between -90 and 90 and p_lng between -180 and 180; fresh boolean;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking and provider_id=auth.uid();
 if not found or not private.trip_window(b) then raise exception 'You can share your way from 3 hours before a confirmed visit'; end if;
 fresh:=not exists(select 1 from private.visit_trips where booking_id=b.id);
 insert into private.visit_trips(booking_id,provider_id,lat,lng,accuracy_m,located_at)
 values(b.id,auth.uid(),case when ok then p_lat end,case when ok then p_lng end,
  case when ok then private.clean_accuracy(p_accuracy) end,case when ok then now() end)
 on conflict(booking_id) do update set lat=excluded.lat,lng=excluded.lng,accuracy_m=excluded.accuracy_m,located_at=excluded.located_at;
 if fresh then
  perform private.notify(b.patient_id,b.id,'Your professional is on the way','trip:'||b.id||':'||extract(epoch from now())::bigint);
 end if;
end; $$;

-- Called every 15 to 30 seconds by the professional's open page. Updates faster than every 5 seconds are ignored.
create function public.share_trip_position(p_booking uuid,p_lat double precision,p_lng double precision,p_accuracy double precision default null)
returns boolean language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 perform private.check_position(p_lat,p_lng);
 select * into b from public.bookings where id=p_booking and provider_id=auth.uid();
 if not found or not private.trip_window(b) then
  delete from private.visit_trips where booking_id=p_booking and provider_id=auth.uid();
  return false;
 end if;
 update private.visit_trips set lat=p_lat,lng=p_lng,accuracy_m=private.clean_accuracy(p_accuracy),located_at=now()
 where booking_id=b.id and provider_id=auth.uid() and (located_at is null or located_at<now()-interval '5 seconds');
 return exists(select 1 from private.visit_trips where booking_id=b.id);
end; $$;

create function public.stop_trip(p_booking uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 delete from private.visit_trips t where t.booking_id=p_booking
  and (t.provider_id=auth.uid() or private.has_role('admin'));
end; $$;

-- What each side may see: the patient of the visit, its accepted professional, and administrators.
-- Home is the visit's saved pin (if the patient saved one), so the map can show both points.
create function public.trip_for(p_booking uuid)
returns table(active boolean,started_at timestamptz,lat double precision,lng double precision,accuracy_m double precision,
 located_at timestamptz,home_lat double precision,home_lng double precision)
language plpgsql security definer set search_path='' as $$
declare b public.bookings; t private.visit_trips;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking;
 if not found or not (b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null) or private.has_role('admin')) then
  raise exception 'Not permitted';
 end if;
 select * into t from private.visit_trips where booking_id=b.id;
 if found and not private.trip_window(b) then
  delete from private.visit_trips where booking_id=b.id;
  t:=null;
 end if;
 return query select t.booking_id is not null,t.started_at,t.lat,t.lng,t.accuracy_m,t.located_at,b.visit_lat,b.visit_lng;
end; $$;

-- Sharing ends by itself when the visit starts, is cancelled, or moves to another professional.
create function private.end_trip_on_change() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'Confirmed' or new.provider_id is distinct from old.provider_id or new.starts_at<>old.starts_at then
  delete from private.visit_trips where booking_id=new.id;
 end if;
 return new;
end; $$;
revoke all on function private.end_trip_on_change() from public;
create trigger bookings_end_trip after update of status,provider_id,starts_at on public.bookings
 for each row execute function private.end_trip_on_change();

revoke all on function public.start_trip(uuid,double precision,double precision,double precision),
 public.share_trip_position(uuid,double precision,double precision,double precision),
 public.stop_trip(uuid),public.trip_for(uuid) from public;
grant execute on function public.start_trip(uuid,double precision,double precision,double precision),
 public.share_trip_position(uuid,double precision,double precision,double precision),
 public.stop_trip(uuid),public.trip_for(uuid) to authenticated;
