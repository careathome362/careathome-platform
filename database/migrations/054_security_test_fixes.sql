-- Security test (Dec 18) fixes.
-- 1. Family followers no longer see anything once the patient's account is closed.
create or replace function private.follows(p_patient uuid,p_care boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.family_links f join public.profiles p on p.id=f.patient_id
  where f.patient_id=p_patient and f.member_id=auth.uid() and p.active
  and (not p_care or f.level='care'));
$$;
revoke all on function private.follows(uuid,boolean) from public;

-- 2. Family followers see the professional's way, but never the patient's home pin (family never see the address).
create or replace function public.trip_for(p_booking uuid)
returns table(active boolean,started_at timestamptz,lat double precision,lng double precision,accuracy_m double precision,
 located_at timestamptz,home_lat double precision,home_lng double precision)
language plpgsql security definer set search_path='' as $$
declare b public.bookings; t private.visit_trips; own boolean;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking;
 if not found then raise exception 'Not permitted'; end if;
 own:=b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null) or private.has_role('admin');
 if not (own or private.follows(b.patient_id)) then raise exception 'Not permitted'; end if;
 select * into t from private.visit_trips where booking_id=b.id;
 if found and not private.trip_window(b) then
  delete from private.visit_trips where booking_id=b.id;
  t:=null;
 end if;
 return query select t.booking_id is not null,t.started_at,t.lat,t.lng,t.accuracy_m,t.located_at,
  case when own then b.visit_lat end,case when own then b.visit_lng end;
end; $$;

-- 3. Inviting, removing and inviting again could send someone endless "invited you" notifications.
--    A patient can send at most 10 family invitations a day.
create function private.family_invite_limit() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if (select count(*) from public.audit_log where actor=new.patient_id and action='family.invited'
     and created_at>now()-interval '24 hours')>=10 then
  raise exception 'You have sent 10 invitations today. Try again tomorrow';
 end if;
 return new;
end; $$;
revoke all on function private.family_invite_limit() from public;
create trigger family_invite_limit before insert on private.family_links
 for each row execute function private.family_invite_limit();
