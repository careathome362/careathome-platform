-- Family access (B9, approved by the supervisor on 17/12/2026).
-- A patient invites up to 5 family members by email. The invitee signs in (or creates a free
-- account) with that email and accepts. Two levels:
--   'updates': upcoming and past visits, who is coming and when, live tracking, visit updates.
--   'care':    the above plus the professional's visit notes (observations and patient report).
-- Family members never see addresses beyond the area, payments, chat, documents or contacts, and
-- cannot book, cancel or change anything. The patient can change the level or remove anyone at any
-- time; a family member can leave. Every change is written to the audit log.
create table private.family_links(
 id uuid primary key default gen_random_uuid(),
 patient_id uuid not null references public.profiles(id) on delete cascade,
 email text not null check(email=lower(trim(email)) and length(email) between 3 and 254 and email like '%_@_%'),
 member_id uuid references public.profiles(id) on delete cascade,
 name text not null check(length(trim(name)) between 2 and 100),
 relationship text not null default '' check(length(relationship)<=50),
 level text not null check(level in ('updates','care')),
 created_at timestamptz not null default now(),
 accepted_at timestamptz,
 unique(patient_id,email),
 check(member_id is null or member_id<>patient_id),
 check((accepted_at is null)=(member_id is null))
);
create index family_links_member on private.family_links(member_id) where member_id is not null;
create index family_links_email on private.family_links(email) where member_id is null;
alter table private.family_links enable row level security;
revoke all on private.family_links from public;

create function private.my_email() returns text
language sql stable security definer set search_path='' as $$
 select lower(email) from public.identity_users where id=auth.uid() and "emailVerified";
$$;
revoke all on function private.my_email() from public;

-- True when the signed-in person follows this patient (accepted link). Optionally requires 'care'.
create function private.follows(p_patient uuid,p_care boolean default false) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.family_links f where f.patient_id=p_patient and f.member_id=auth.uid()
  and (not p_care or f.level='care'));
$$;
revoke all on function private.follows(uuid,boolean) from public;

create function public.invite_family(p_email text,p_name text,p_relationship text,p_level text)
returns uuid language plpgsql security definer set search_path='' as $$
declare e text:=lower(trim(coalesce(p_email,''))); member uuid; result uuid; me text;
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 if e !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' or length(e)>254 then raise exception 'Enter a valid email address'; end if;
 if length(trim(coalesce(p_name,''))) not between 2 and 100 or length(coalesce(p_relationship,''))>50 then
  raise exception 'Enter a name of 2 to 100 characters';
 end if;
 if p_level not in ('updates','care') then raise exception 'Choose what they can see'; end if;
 select lower(email) into me from public.identity_users where id=auth.uid();
 if e=me then raise exception 'You cannot invite yourself'; end if;
 if (select count(*) from private.family_links where patient_id=auth.uid())>=5 then
  raise exception 'You can invite up to 5 family members';
 end if;
 if exists(select 1 from private.family_links where patient_id=auth.uid() and email=e) then
  raise exception 'This person is already invited';
 end if;
 insert into private.family_links(patient_id,email,name,relationship,level)
 values(auth.uid(),e,trim(p_name),trim(coalesce(p_relationship,'')),p_level) returning id into result;
 select id into member from public.identity_users where lower(email)=e;
 if member is not null then
  perform private.notify(member,null,(select name from public.profiles where id=auth.uid())||' invited you to follow their care','family:'||result);
 end if;
 insert into public.audit_log(actor,action,target) values(auth.uid(),'family.invited',result);
 return result;
end; $$;

create function public.set_family_level(p_link uuid,p_level text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() or p_level not in ('updates','care') then raise exception 'Not permitted'; end if;
 update private.family_links set level=p_level where id=p_link and patient_id=auth.uid();
 if not found then raise exception 'Not permitted'; end if;
 insert into public.audit_log(actor,action,target) values(auth.uid(),'family.level:'||p_level,p_link);
end; $$;

-- The patient removes someone, or a family member leaves (or declines an invitation).
create function public.remove_family(p_link uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 delete from private.family_links where id=p_link
  and (patient_id=auth.uid() or member_id=auth.uid() or (member_id is null and email=private.my_email()));
 if not found then raise exception 'Not permitted'; end if;
 insert into public.audit_log(actor,action,target) values(auth.uid(),'family.removed',p_link);
end; $$;

create function public.accept_family(p_link uuid) returns void
language plpgsql security definer set search_path='' as $$
declare f private.family_links;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 update private.family_links set member_id=auth.uid(),accepted_at=now()
 where id=p_link and member_id is null and email=private.my_email() and patient_id<>auth.uid()
 returning * into f;
 if not found then raise exception 'This invitation is not for your account'; end if;
 perform private.notify(f.patient_id,null,f.name||' accepted your family invitation','family:'||f.id||':accepted');
 insert into public.audit_log(actor,action,target) values(auth.uid(),'family.accepted',p_link);
end; $$;

-- The patient's own list of family members.
create function public.my_family()
returns table(id uuid,email text,name text,relationship text,level text,created_at timestamptz,accepted_at timestamptz)
language sql stable security definer set search_path='' as $$
 select f.id,f.email,f.name,f.relationship,f.level,f.created_at,f.accepted_at
 from private.family_links f where f.patient_id=auth.uid() and private.active_user() order by f.created_at;
$$;

-- People the signed-in person follows, and invitations waiting for them.
create function public.family_i_follow()
returns table(id uuid,patient_id uuid,patient_name text,relationship text,level text,accepted boolean)
language sql stable security definer set search_path='' as $$
 select f.id,f.patient_id,p.name,f.relationship,f.level,f.member_id is not null
 from private.family_links f join public.profiles p on p.id=f.patient_id
 where private.active_user() and p.active
  and (f.member_id=auth.uid() or (f.member_id is null and f.email=private.my_email()))
 order by f.member_id is null desc,p.name;
$$;

-- A followed patient's visits: service, time, status, professional and area only.
create function public.family_visits(p_patient uuid)
returns table(id uuid,service text,starts_at timestamptz,ends_at timestamptz,status text,professional text,
 provider_id uuid,area text,accepted boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not private.follows(p_patient) then raise exception 'Not permitted'; end if;
 return query select b.id,s.name,b.starts_at,b.ends_at,b.status::text,pp.public_name,b.provider_id,b.area,b.accepted_at is not null
 from public.bookings b join public.services s on s.id=b.service_id
 left join public.provider_profiles pp on pp.id=b.provider_id and b.accepted_at is not null
 where b.patient_id=p_patient
 order by b.starts_at desc limit 100;
end; $$;

-- Visit notes, for the 'care' level only.
create function public.family_notes(p_patient uuid)
returns table(booking_id uuid,visit_at timestamptz,author_name text,observations text,patient_report text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not private.follows(p_patient,true) then raise exception 'Not permitted'; end if;
 return query select r.booking_id,r.visit_at,r.author_name,r.observations,r.patient_report
 from public.session_records r where r.patient_id=p_patient order by r.visit_at desc limit 20;
end; $$;

-- Live tracking (050): followers may watch the professional's way too.
create or replace function public.trip_for(p_booking uuid)
returns table(active boolean,started_at timestamptz,lat double precision,lng double precision,accuracy_m double precision,
 located_at timestamptz,home_lat double precision,home_lng double precision)
language plpgsql security definer set search_path='' as $$
declare b public.bookings; t private.visit_trips;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking;
 if not found or not (b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null)
  or private.has_role('admin') or private.follows(b.patient_id)) then
  raise exception 'Not permitted';
 end if;
 select * into t from private.visit_trips where booking_id=b.id;
 if found and not private.trip_window(b) then
  delete from private.visit_trips where booking_id=b.id;
  t:=null;
 end if;
 return query select t.booking_id is not null,t.started_at,t.lat,t.lng,t.accuracy_m,t.located_at,b.visit_lat,b.visit_lng;
end; $$;

-- Followers hear about the moments that matter: confirmed, on the way, started, finished, cancelled.
create function private.family_booking_event() returns trigger
language plpgsql security definer set search_path='' as $$
declare b public.bookings; who text; f record;
begin
 if new.new_status::text not in ('Confirmed','In Progress','Completed','Cancelled')
  or new.old_status is not distinct from new.new_status then return new; end if;
 select * into b from public.bookings where id=new.booking_id;
 select split_part(name,' ',1) into who from public.profiles where id=b.patient_id;
 for f in select id,member_id from private.family_links where patient_id=b.patient_id and member_id is not null loop
  perform private.notify(f.member_id,null,
   case new.new_status::text when 'Confirmed' then who||'''s visit is confirmed'
    when 'In Progress' then who||'''s visit has started'
    when 'Completed' then who||'''s visit is finished'
    else who||'''s visit was cancelled' end,
   'history:'||new.id||':family:'||f.id);
 end loop;
 return new;
end; $$;
revoke all on function private.family_booking_event() from public;
create trigger booking_history_family after insert on public.booking_history
 for each row execute function private.family_booking_event();

create or replace function public.start_trip(p_booking uuid,p_lat double precision default null,p_lng double precision default null,p_accuracy double precision default null)
returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; ok boolean:=p_lat between -90 and 90 and p_lng between -180 and 180; fresh boolean; f record;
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
  for f in select id,member_id from private.family_links where patient_id=b.patient_id and member_id is not null loop
   perform private.notify(f.member_id,null,
    (select split_part(name,' ',1) from public.profiles where id=b.patient_id)||'''s professional is on the way',
    'trip:'||b.id||':'||extract(epoch from now())::bigint||':family:'||f.id);
  end loop;
 end if;
end; $$;

revoke all on function public.invite_family(text,text,text,text),public.set_family_level(uuid,text),
 public.remove_family(uuid),public.accept_family(uuid),public.my_family(),public.family_i_follow(),
 public.family_visits(uuid),public.family_notes(uuid) from public;
grant execute on function public.invite_family(text,text,text,text),public.set_family_level(uuid,text),
 public.remove_family(uuid),public.accept_family(uuid),public.my_family(),public.family_i_follow(),
 public.family_visits(uuid),public.family_notes(uuid) to authenticated;
