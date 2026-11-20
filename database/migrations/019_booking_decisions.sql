-- Booking decisions (SRS v1.0 FR-020 – FR-024, BR-003): the chosen professional accepts or
-- declines a request before it becomes Confirmed. Administrators offer unchosen, declined or
-- unanswered requests to another professional, who must also accept.

alter table public.bookings add column respond_by timestamptz, add column accepted_at timestamptz;
-- Visits assigned before this change were confirmed by administrators; count those as accepted
-- so their professionals keep access once access requires acceptance.
update public.bookings b set accepted_at=coalesce(
 (select min(h.created_at) from public.booking_history h where h.booking_id=b.id and h.new_status='Confirmed'),now())
where b.provider_id is not null;
alter table public.bookings add constraint bookings_confirmed_needs_acceptance
 check(status not in ('Confirmed','In Progress','Completed') or accepted_at is not null);

create table public.booking_declines (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.bookings(id),
 provider_id uuid not null references public.provider_profiles(id),
 reason text not null check(length(reason) between 3 and 500),
 created_at timestamptz not null default now(),
 unique(booking_id,provider_id)
);
alter table public.booking_declines enable row level security;
create policy booking_declines_read on public.booking_declines for select to authenticated using(
 private.active_user() and (private.has_role('admin')
 or exists(select 1 from public.bookings b where b.id=booking_id and b.patient_id=auth.uid())));
grant select on public.booking_declines to authenticated;

alter table public.settings
 add column decision_window_hours integer not null default 24 check(decision_window_hours between 1 and 72),
 add column decision_lead_hours integer not null default 12 check(decision_lead_hours between 1 and 48);

-- Respond-by rule: the window after the request, closing no later than the lead time before the visit.
create function private.decision_deadline(p_start timestamptz) returns timestamptz
language plpgsql stable security definer set search_path='' as $$
declare c public.settings; deadline timestamptz;
begin
 select * into c from public.settings where id;
 deadline:=least(now()+make_interval(hours=>c.decision_window_hours),p_start-make_interval(hours=>c.decision_lead_hours));
 if deadline<now()+interval '1 hour' then raise exception 'Visit too soon for a decision'; end if;
 return deadline;
end; $$;

drop function public.request_booking(uuid,timestamptz,text,text,uuid);
create function public.request_booking(p_service uuid,p_start timestamptz,p_address text,p_area text,p_request_key uuid,p_provider uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; new_id uuid; end_time timestamptz; deadline timestamptz; initial public.booking_status;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 -- Serialise retries per patient; return the original request, never change it.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text,0));
 select id into new_id from public.bookings where patient_id=auth.uid() and request_key=p_request_key;
 if new_id is not null then return new_id; end if;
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
 insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,currency,request_key)
 values(auth.uid(),svc.id,p_provider,p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes),trim(p_address),trim(p_area),
 initial,deadline,svc.price_minor,svc.currency,p_request_key)
 returning id into new_id;
 insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
 values(new_id,initial,p_provider,auth.uid(),case when p_provider is null then 'Patient asked the care team to choose' else 'Patient chose a professional' end);
 return new_id;
end; $$;

revoke all on function private.decision_deadline(timestamptz) from public;
revoke all on function public.request_booking(uuid,timestamptz,text,text,uuid,uuid) from public;
grant execute on function public.request_booking(uuid,timestamptz,text,text,uuid,uuid) to authenticated;

-- The chosen professional accepts: availability is rechecked and the exclusion constraint is the final guard.
create function public.accept_booking(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; buffer integer;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 perform 1 from public.provider_profiles where id=auth.uid() for update;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.provider_id is distinct from auth.uid() or b.status<>'Requested' or b.accepted_at is not null
 or b.respond_by is null or b.respond_by<=now() then raise exception 'Request is no longer open'; end if;
 select travel_buffer_minutes into buffer from public.settings where id;
 if not private.eligible(b.provider_id,b.service_id,b.area,b.starts_at,b.ends_at,b.ends_at+make_interval(mins=>buffer),b.id) then
  raise exception 'You are no longer available for this visit';
 end if;
 begin
  update public.bookings set status='Confirmed',accepted_at=now(),respond_by=null,busy_until=ends_at+make_interval(mins=>buffer) where id=b.id;
 exception when exclusion_violation then
  raise exception 'You are no longer available for this visit';
 end;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
 values(b.id,b.status,'Confirmed',b.provider_id,b.provider_id,auth.uid(),'Professional accepted');
 perform private.audit('booking_accepted',b.id);
end; $$;

-- Declining records why, keeps the professional from being offered this visit again, and returns it to the queue.
create function public.decline_booking(p_booking uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.provider_id is distinct from auth.uid() or b.status<>'Requested' or b.accepted_at is not null then
  raise exception 'Request is no longer open';
 end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 500 then raise exception 'Reason is required'; end if;
 insert into public.booking_declines(booking_id,provider_id,reason) values(b.id,b.provider_id,trim(p_reason))
 on conflict(booking_id,provider_id) do update set reason=excluded.reason,created_at=now();
 update public.bookings set status='Pending Assignment',provider_id=null,respond_by=null where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
 values(b.id,b.status,'Pending Assignment',b.provider_id,null,auth.uid(),'Declined: '||trim(p_reason));
 perform private.audit('booking_declined',b.id);
end; $$;

-- Professionals read a booking, its address and history only after accepting it.
drop policy booking_access on public.bookings;
create policy booking_access on public.bookings for select to authenticated using(private.active_user() and (
 patient_id=auth.uid() or (provider_id=auth.uid() and accepted_at is not null) or private.has_role('admin')));

-- Open requests for the signed-in professional, without the street address or full patient name.
create function public.provider_requests(p_booking uuid default null)
returns table(id uuid,service_name text,duration_minutes integer,price_minor integer,currency text,starts_at timestamptz,
 ends_at timestamptz,area text,patient_label text,respond_by timestamptz)
language sql stable security definer set search_path='' as $$
 select b.id,s.name,s.duration_minutes,b.price_minor,b.currency,b.starts_at,b.ends_at,b.area,
  split_part(trim(p.name),' ',1)||case when split_part(trim(p.name),' ',2)<>''
   then ' '||upper(left(split_part(trim(p.name),' ',2),1))||'.' else '' end,
  b.respond_by
 from public.bookings b join public.services s on s.id=b.service_id join public.profiles p on p.id=b.patient_id
 where private.has_role('provider') and b.provider_id=auth.uid() and b.status='Requested' and b.accepted_at is null
 and b.respond_by>now() and (p_booking is null or b.id=p_booking)
 order by b.respond_by;
$$;

revoke all on function public.accept_booking(uuid),public.decline_booking(uuid,text),public.provider_requests(uuid) from public;
grant execute on function public.accept_booking(uuid),public.decline_booking(uuid,text),public.provider_requests(uuid) to authenticated;

-- Assignment becomes an offer: the professional must still accept before the visit is confirmed.
create or replace function public.assign_booking(p_booking uuid,p_provider uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; buffer integer; deadline timestamptz;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 perform 1 from public.provider_profiles where id=p_provider for update;
 select * into b from public.bookings where id=p_booking for update;
 if not found or not (b.status in ('Pending Assignment','Reassignment Required')
  or (b.status='Requested' and b.accepted_at is null and b.respond_by<now()))
  or b.starts_at<=now() or length(trim(p_reason)) not between 3 and 500 then
  raise exception 'Booking must be in an assignment queue with a future time and reason';
 end if;
 if not private.account_active(b.patient_id) then raise exception 'Patient account is inactive'; end if;
 if exists(select 1 from public.booking_declines d where d.booking_id=b.id and d.provider_id=p_provider) then
  raise exception 'This professional already declined this visit';
 end if;
 select travel_buffer_minutes into buffer from public.settings where id;
 if not private.eligible(p_provider,b.service_id,b.area,b.starts_at,b.ends_at,b.ends_at+make_interval(mins=>buffer),b.id) then
  raise exception 'Provider is ineligible or unavailable for this visit';
 end if;
 deadline:=private.decision_deadline(b.starts_at);
 update public.bookings set provider_id=p_provider,status='Requested',respond_by=deadline,accepted_at=null where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
 values(b.id,b.status,'Requested',b.provider_id,p_provider,auth.uid(),trim(p_reason));
 perform private.audit('booking_offered',b.id);
end; $$;

-- The patient picks someone else after a decline, a missed deadline or a professional dropping out.
create function public.choose_provider(p_booking uuid,p_provider uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; buffer integer; deadline timestamptz;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 perform 1 from public.provider_profiles where id=p_provider for update;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or b.starts_at<=now() or not (b.status in ('Pending Assignment','Reassignment Required')
  or (b.status='Requested' and b.accepted_at is null and b.respond_by<now())) then
  raise exception 'Request is no longer open';
 end if;
 if exists(select 1 from public.booking_declines d where d.booking_id=b.id and d.provider_id=p_provider) then
  raise exception 'This professional already declined this visit';
 end if;
 select travel_buffer_minutes into buffer from public.settings where id;
 if not private.eligible(p_provider,b.service_id,b.area,b.starts_at,b.ends_at,b.ends_at+make_interval(mins=>buffer),b.id) then
  raise exception 'Professional unavailable';
 end if;
 deadline:=private.decision_deadline(b.starts_at);
 update public.bookings set provider_id=p_provider,status='Requested',respond_by=deadline,accepted_at=null where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
 values(b.id,b.status,'Requested',b.provider_id,p_provider,auth.uid(),'Patient chose another professional');
end; $$;

-- Rescheduling an open request keeps the professional only if they are free at the new time.
create or replace function public.reschedule_booking(p_booking uuid,p_start timestamptz,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; new_end timestamptz; conf public.settings; deadline timestamptz;
begin
 -- Lock provider first, in the same order used by assignment/availability.
 perform 1 from public.provider_profiles where id=(select provider_id from public.bookings where id=p_booking) for update;
 select * into b from public.bookings where id=p_booking for update;
 if not found or not(private.admin_allowed() or (private.has_role('patient') and b.patient_id=auth.uid())) then raise exception 'Not permitted'; end if;
 select * into conf from public.settings where id;
 if b.status not in ('Requested','Pending Assignment','Confirmed','Reassignment Required') or p_start<=now() or p_start>now()+interval '180 days' or length(trim(p_reason)) not between 3 and 500 then raise exception 'Invalid reschedule'; end if;
 if not private.admin_allowed() and b.starts_at<now()+make_interval(hours=>conf.cancellation_cutoff_hours) then raise exception 'Rescheduling cutoff reached; contact support'; end if;
 new_end:=p_start+(b.ends_at-b.starts_at);
 if b.status='Confirmed' and not private.eligible(b.provider_id,b.service_id,b.area,p_start,new_end,new_end+make_interval(mins=>conf.travel_buffer_minutes),b.id) then raise exception 'Provider unavailable at the new time'; end if;
 -- A visit nobody has accepted yet must still leave time for a decision at its new time.
 if b.status in ('Requested','Pending Assignment') then perform private.decision_deadline(p_start); end if;
 if b.status='Requested' and b.provider_id is not null and b.accepted_at is null then
  if private.eligible(b.provider_id,b.service_id,b.area,p_start,new_end,new_end+make_interval(mins=>conf.travel_buffer_minutes),b.id) then
   deadline:=private.decision_deadline(p_start);
   update public.bookings set starts_at=p_start,ends_at=new_end,busy_until=new_end+make_interval(mins=>conf.travel_buffer_minutes),respond_by=deadline where id=b.id;
   insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason,old_start,new_start)
   values(b.id,b.status,b.status,b.provider_id,b.provider_id,auth.uid(),p_reason,b.starts_at,p_start);
  else
   update public.bookings set starts_at=p_start,ends_at=new_end,busy_until=new_end+make_interval(mins=>conf.travel_buffer_minutes),
    status='Pending Assignment',provider_id=null,respond_by=null where id=b.id;
   insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason,old_start,new_start)
   values(b.id,b.status,'Pending Assignment',b.provider_id,null,auth.uid(),'Rescheduled; professional not available at the new time',b.starts_at,p_start);
  end if;
  return;
 end if;
 update public.bookings set starts_at=p_start,ends_at=new_end,busy_until=new_end+make_interval(mins=>conf.travel_buffer_minutes) where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason,old_start,new_start) values(b.id,b.status,b.status,b.provider_id,b.provider_id,auth.uid(),p_reason,b.starts_at,p_start);
end; $$;

-- Requests nobody answered in time go back to the care team. Overdue state is also derived in queries,
-- so nothing depends on this running on a schedule.
create function public.expire_overdue_requests() returns integer language plpgsql security definer set search_path='' as $$
declare b public.bookings; n integer:=0;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 for b in select * from public.bookings where status='Requested' and accepted_at is null and respond_by<now() for update loop
  update public.bookings set status='Pending Assignment',provider_id=null,respond_by=null where id=b.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(b.id,b.status,'Pending Assignment',b.provider_id,null,auth.uid(),'No reply by deadline');
  n:=n+1;
 end loop;
 return n;
end; $$;

-- A professional who is suspended, deactivated or back under review also gives up open requests.
create or replace function private.release_provider(p_provider uuid,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 for b in select * from public.bookings where provider_id=p_provider and status='Confirmed' and ends_at>now() for update loop
  update public.bookings set status='Reassignment Required' where id=b.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(b.id,b.status,'Reassignment Required',p_provider,p_provider,auth.uid(),p_reason);
 end loop;
 for b in select * from public.bookings where provider_id=p_provider and status='Requested' and accepted_at is null for update loop
  update public.bookings set status='Pending Assignment',provider_id=null,respond_by=null where id=b.id;
  insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
  values(b.id,b.status,'Pending Assignment',p_provider,null,auth.uid(),p_reason);
 end loop;
end; $$;

drop function public.save_settings(text,text,integer,integer,boolean,boolean);
create function public.save_settings(p_timezone text,p_currency text,p_buffer integer,p_cutoff integer,p_expiry boolean,p_mfa boolean,
 p_window integer default null,p_lead integer default null) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if p_timezone not in ('Asia/Karachi','UTC','Asia/Dubai') or p_currency !~ '^[A-Z]{3}$' then raise exception 'Unsupported settings'; end if;
 if p_mfa and coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'Verify your authenticator before requiring MFA'; end if;
 update public.settings set timezone=p_timezone,currency=p_currency,travel_buffer_minutes=p_buffer,cancellation_cutoff_hours=p_cutoff,
  enforce_credential_expiry=p_expiry,require_admin_mfa=p_mfa,
  decision_window_hours=coalesce(p_window,decision_window_hours),decision_lead_hours=coalesce(p_lead,decision_lead_hours) where id;
 perform private.audit('settings_updated',auth.uid());
end; $$;

revoke all on function public.choose_provider(uuid,uuid),public.expire_overdue_requests(),
 public.save_settings(text,text,integer,integer,boolean,boolean,integer,integer) from public;
grant execute on function public.choose_provider(uuid,uuid),public.expire_overdue_requests(),
 public.save_settings(text,text,integer,integer,boolean,boolean,integer,integer) to authenticated;

-- Status names as people see them (SRS wording); stored values are unchanged.
create function private.status_label(p_status public.booking_status,p_has_provider boolean) returns text
language sql immutable set search_path='' as $$
 select case p_status
  when 'Requested' then case when p_has_provider then 'Pending' else 'Pending review' end
  when 'Pending Assignment' then 'Finding a professional'
  when 'Reassignment Required' then 'Finding a new professional'
  else p_status::text end;
$$;

-- Notifications say what happened and what comes next.
create or replace function private.booking_event() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.bookings; tz text; patient_title text; provider_title text; previous_title text;
 new_name text; old_name text;
begin
 select * into b from public.bookings where id=new.booking_id;
 select timezone into tz from public.settings where id;
 select public_name into new_name from public.provider_profiles where id=new.new_provider;
 select public_name into old_name from public.provider_profiles where id=new.old_provider;
 if new.new_status='Requested' and new.new_provider is not null
  and (new.old_status is distinct from 'Requested' or new.old_provider is distinct from new.new_provider) then
  provider_title:='New visit request: respond by '||to_char(b.respond_by at time zone tz,'Dy DD Mon, HH12:MI AM');
  patient_title:='Request sent to '||coalesce(new_name,'your professional');
 elsif new.old_status='Requested' and new.new_status='Confirmed' then
  patient_title:='Your visit is confirmed';
  provider_title:='Visit confirmed';
 elsif new.reason like 'Declined:%' then
  patient_title:=coalesce(old_name,'Your professional')||' couldn''t take this visit';
 elsif new.reason='No reply by deadline' then
  patient_title:='No reply yet: your care team is finding a professional';
  previous_title:='A visit request expired without a reply';
 else
  patient_title:='Visit update: '||private.status_label(new.new_status,new.new_provider is not null);
  provider_title:=patient_title;
  previous_title:='Your visit assignment changed';
 end if;
 perform private.notify(b.patient_id,new.booking_id,patient_title,'history:'||new.id||':patient');
 if provider_title is not null then
  perform private.notify(new.new_provider,new.booking_id,provider_title,'history:'||new.id||':provider');
 end if;
 if previous_title is not null and new.old_provider is distinct from new.new_provider then
  perform private.notify(new.old_provider,new.booking_id,previous_title,'history:'||new.id||':previous');
 end if;
 return new;
end; $$;
revoke all on function private.status_label(public.booking_status,boolean) from public;
