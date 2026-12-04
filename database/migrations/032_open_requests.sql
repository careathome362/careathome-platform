-- Open requests with price offers (docs/design/2026-11-28-open-requests.md).
-- A patient posts a request with a price; eligible professionals accept it or offer their own price;
-- the patient chooses one and the visit is confirmed at once, with no administrator step. Private
-- requests to one professional keep working with the same short timing. Every rule lives here.

-- 1. Policy settings (administrator-adjustable through save_request_policy in 033).
alter table public.settings
 add column open_request_minutes integer not null default 60 check(open_request_minutes between 10 and 240),
 add column min_notice_minutes integer not null default 120 check(min_notice_minutes between 30 and 2880),
 add column open_request_lead_minutes integer not null default 60 check(open_request_lead_minutes between 15 and 720),
 add column price_band_min_percent integer not null default 70 check(price_band_min_percent between 10 and 100),
 add column price_band_max_percent integer not null default 150 check(price_band_max_percent between 100 and 400),
 add column patient_free_cancel_hours integer not null default 6 check(patient_free_cancel_hours between 0 and 72),
 add column late_cancel_fee_percent integer not null default 20 check(late_cancel_fee_percent between 0 and 100),
 add column provider_strike_hours integer not null default 12 check(provider_strike_hours between 0 and 72),
 add column strike_limit integer not null default 3 check(strike_limit between 1 and 20),
 add column strike_window_days integer not null default 30 check(strike_window_days between 1 and 365),
 add column pause_days integer not null default 7 check(pause_days between 1 and 90);

-- 2. Data.
alter table public.bookings
 add column open_until timestamptz,
 add column patient_price_minor integer check(patient_price_minor>0),
 add column standard_price_minor integer check(standard_price_minor>0),
 add column late_cancellation boolean not null default false;
alter table public.booking_history
 add column reason_code text,
 add column late boolean not null default false;

create table public.booking_offers (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.bookings(id),
 provider_id uuid not null references public.provider_profiles(id),
 price_minor integer not null check(price_minor>0),
 note text check(note is null or length(note)<=200),
 status text not null default 'Live' check(status in ('Live','Withdrawn','Chosen','Lost','Expired')),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index booking_offers_one_live on public.booking_offers(booking_id,provider_id) where status='Live';
create index booking_offers_booking on public.booking_offers(booking_id,status);
alter table public.booking_offers enable row level security;
create policy offer_access on public.booking_offers for select to authenticated using(private.active_user() and (
 provider_id=auth.uid()
 or exists(select 1 from public.bookings b where b.id=booking_id and b.patient_id=auth.uid())
 or private.has_role('admin')));
grant select on public.booking_offers to authenticated;

-- Pauses after repeated late cancellations (written by 033). Private: a pause is not public information.
create table private.provider_pauses (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.provider_profiles(id),
 paused_until timestamptz not null,
 reason text not null,
 created_at timestamptz not null default now(),
 lifted_at timestamptz,
 lifted_by uuid references public.profiles(id),
 lift_reason text
);
create index provider_pauses_active on private.provider_pauses(provider_id,paused_until);

-- Offer changes, for the 30-per-hour limit.
create table private.offer_events (provider_id uuid not null, created_at timestamptz not null default now());
create index offer_events_recent on private.offer_events(provider_id,created_at);

-- 3. Helpers.

-- 70-150% of the standard price (settings), rounded inward to Rs 100 steps.
create function private.price_band(p_standard integer) returns table(min_minor integer,max_minor integer)
language sql stable security definer set search_path='' as $$
 select lo,greatest(hi,lo) from (
  select (ceil(p_standard*s.price_band_min_percent/1000000.0)*10000)::integer lo,
   (floor(p_standard*s.price_band_max_percent/1000000.0)*10000)::integer hi
  from public.settings s where s.id) b;
$$;
create function private.price_allowed(p_standard integer,p_price integer) returns boolean
language sql stable security definer set search_path='' as $$
 select p_price is not null and p_price%10000=0 and p_price between b.min_minor and b.max_minor from private.price_band(p_standard) b;
$$;

-- When an open or private request closes: an hour from now, or an hour before the visit if sooner.
create function private.request_window(p_start timestamptz) returns timestamptz
language plpgsql stable security definer set search_path='' as $$
declare c public.settings; w timestamptz;
begin
 select * into c from public.settings where id;
 if p_start<now()+make_interval(mins=>c.min_notice_minutes) then raise exception 'Visit too soon for offers'; end if;
 w:=least(now()+make_interval(mins=>c.open_request_minutes),p_start-make_interval(mins=>c.open_request_lead_minutes));
 if w<now()+interval '10 minutes' then raise exception 'Visit too soon for offers'; end if;
 return w;
end; $$;

create function private.is_paused(p_provider uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.provider_pauses p where p.provider_id=p_provider and p.paused_until>now() and p.lifted_at is null);
$$;

-- A professional may offer on an open request, or on a private request addressed to them, while it is
-- open, they are active, not paused, match the gender choice, have not declined it, and are eligible.
create function private.can_offer(p_provider uuid,p_booking uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.bookings b
  where b.id=p_booking and b.status='Requested' and b.accepted_at is null
  and ((b.provider_id is null and b.open_until>now()) or (b.provider_id=p_provider and b.respond_by>now()))
  and exists(select 1 from public.profiles pr where pr.id=p_provider and pr.role='provider' and pr.active)
  and not private.is_paused(p_provider)
  and (b.gender_preference is null
   or (select pp.gender from public.provider_profiles pp where pp.id=p_provider) is not distinct from b.gender_preference)
  and not exists(select 1 from public.booking_declines d where d.booking_id=b.id and d.provider_id=p_provider)
  and private.eligible(p_provider,b.service_id,b.area,b.starts_at,b.ends_at,b.busy_until,b.id));
$$;

-- Cancellations by the professional (033 reason codes) against completed visits, last 90 days, in %.
create function private.cancellation_rate(p_provider uuid) returns integer
language sql stable security definer set search_path='' as $$
 select case when c+d=0 then 0 else round(100.0*c/(c+d))::integer end from (
  select (select count(*) from public.booking_history h where h.actor=p_provider and h.created_at>now()-interval '90 days'
    and h.reason_code in ('emergency','illness','transport','unsafe_location','schedule_conflict','other')) c,
   (select count(*) from public.bookings x where x.provider_id=p_provider and x.status='Completed'
    and x.ends_at>now()-interval '90 days') d) t;
$$;

-- Tells every professional who may offer; one email per professional per 15 minutes at most.
create function private.announce_open_request(p_booking uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare b public.bookings; svc public.services; tz text; p record; nid uuid; n integer:=0; title text;
begin
 select * into b from public.bookings where id=p_booking;
 select * into svc from public.services where id=b.service_id;
 select timezone into tz from public.settings where id;
 title:=case when b.starts_at<now()+interval '6 hours' then 'Urgent request near you: ' else 'New request near you: ' end
  ||svc.name||', '||to_char(b.starts_at at time zone tz,'Dy DD Mon, HH12:MI AM');
 for p in select pp.id from public.provider_profiles pp where private.can_offer(pp.id,b.id) loop
  insert into public.notifications(user_id,booking_id,title,body,event_key)
  values(p.id,b.id,title,'Open your workspace to accept the price or offer your own.',
   'open:'||b.id||':'||p.id||':'||extract(epoch from b.open_until)::bigint)
  on conflict(event_key) do nothing returning id into nid;
  if nid is not null then
   n:=n+1;
   if not exists(select 1 from private.email_outbox o join public.notifications x on x.id=o.notification_id
    where x.user_id=p.id and x.event_key like 'open:%' and x.id<>nid and x.created_at>now()-interval '15 minutes') then
    insert into private.email_outbox(notification_id) values(nid);
   end if;
  end if;
 end loop;
 return n;
end; $$;

-- 4. Posting.
create function public.post_open_request(p_service uuid,p_start timestamptz,p_address text,p_area text,p_request_key uuid,
 p_price integer,p_gender text default null,p_lat double precision default null,p_lng double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; new_id uuid; end_time timestamptz; win timestamptz; wanted text;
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
 if not private.price_allowed(svc.price_minor,p_price) then raise exception 'Price outside the allowed range'; end if;
 win:=private.request_window(p_start);
 select * into config from public.settings where id;
 end_time:=p_start+make_interval(mins=>svc.duration_minutes);
 if (select count(*) from public.bookings b where b.patient_id=auth.uid() and b.status='Requested'
  and b.provider_id is null and b.open_until>now())>=3 then
  raise exception 'Too many open requests';
 end if;
 if exists(select 1 from public.bookings b where b.patient_id=auth.uid() and b.status='Requested' and b.provider_id is null
  and b.open_until>now() and tstzrange(b.starts_at,b.ends_at,'[)')&&tstzrange(p_start,end_time,'[)')) then
  raise exception 'You already have an open request at this time';
 end if;
 insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,open_until,
  price_minor,patient_price_minor,standard_price_minor,currency,request_key,gender_preference,visit_lat,visit_lng)
 values(auth.uid(),svc.id,null,p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes),trim(p_address),trim(p_area),
  'Requested',null,win,p_price,p_price,svc.price_minor,svc.currency,p_request_key,wanted,vlat,vlng)
 returning id into new_id;
 insert into public.booking_history(booking_id,new_status,actor,reason)
 values(new_id,'Requested',auth.uid(),'Open request posted at '||private.rupees(p_price));
 perform private.announce_open_request(new_id);
 perform private.audit('open_request_posted',new_id);
 return new_id;
end; $$;

-- 5. What professionals see: open requests they may offer on, and private requests to them. No address,
-- phone or full name.
create function public.open_requests_for_me()
returns table(booking_id uuid,service_name text,area text,starts_at timestamptz,duration_minutes integer,patient_first_name text,
 patient_price_minor integer,standard_price_minor integer,band_min_minor integer,band_max_minor integer,urgent boolean,
 open_until timestamptz,gender_preference text,private_request boolean,my_offer_minor integer,my_offer_note text)
language sql stable security definer set search_path='' as $$
 select b.id,s.name,b.area,b.starts_at,s.duration_minutes,split_part(trim(p.name),' ',1),
  coalesce(b.patient_price_minor,b.price_minor),coalesce(b.standard_price_minor,s.price_minor),band.min_minor,band.max_minor,
  b.starts_at<now()+interval '6 hours',coalesce(b.open_until,b.respond_by),b.gender_preference,b.provider_id is not null,
  o.price_minor,o.note
 from public.bookings b
 join public.services s on s.id=b.service_id
 join public.profiles p on p.id=b.patient_id
 cross join lateral private.price_band(coalesce(b.standard_price_minor,s.price_minor)) band
 left join public.booking_offers o on o.booking_id=b.id and o.provider_id=auth.uid() and o.status='Live'
 where private.has_role('provider') and b.status='Requested' and b.accepted_at is null
 and ((b.provider_id is null and b.open_until>now()) or (b.provider_id=auth.uid() and b.respond_by>now()))
 and private.can_offer(auth.uid(),b.id)
 order by b.starts_at<now()+interval '6 hours' desc,b.starts_at;
$$;

-- 6. Offers.
create function public.make_offer(p_booking uuid,p_price integer,p_note text default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare b public.bookings; existing uuid; oid uuid; standard integer; who text;
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or not private.can_offer(auth.uid(),b.id) then raise exception 'This request is no longer open'; end if;
 standard:=coalesce(b.standard_price_minor,(select price_minor from public.services where id=b.service_id));
 if not private.price_allowed(standard,p_price) then raise exception 'Price outside the allowed range'; end if;
 if p_note is not null and length(trim(p_note))>200 then raise exception 'Keep the note under 200 characters'; end if;
 if (select count(*) from private.offer_events e where e.provider_id=auth.uid() and e.created_at>now()-interval '1 hour')>=30 then
  raise exception 'Too many offer changes. Try again later';
 end if;
 insert into private.offer_events(provider_id) values(auth.uid());
 select id into existing from public.booking_offers where booking_id=b.id and provider_id=auth.uid() and status='Live' for update;
 if existing is null then
  insert into public.booking_offers(booking_id,provider_id,price_minor,note)
  values(b.id,auth.uid(),p_price,nullif(trim(p_note),'')) returning id into oid;
  select public_name into who from public.provider_profiles where id=auth.uid();
  perform private.notify(b.patient_id,b.id,'New offer: '||private.rupees(p_price)||' from '||coalesce(who,'a professional'),'offer:'||oid);
 else
  update public.booking_offers set price_minor=p_price,note=nullif(trim(p_note),''),updated_at=now() where id=existing;
  oid:=existing;
 end if;
 return oid;
end; $$;

create function public.withdraw_offer(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 update public.booking_offers set status='Withdrawn',updated_at=now()
 where booking_id=p_booking and provider_id=auth.uid() and status='Live';
 if not found then raise exception 'No live offer to withdraw'; end if;
 insert into private.offer_events(provider_id) values(auth.uid());
end; $$;

-- Live offers on the caller's open request (or any, for administrators), cheapest first.
create function public.offers_for(p_booking uuid)
returns table(offer_id uuid,provider_id uuid,public_name text,gender text,experience_years integer,rating numeric,completed integer,
 cancellation_rate integer,price_minor integer,note text,accepted_patient_price boolean,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare b public.bookings;
begin
 select * into b from public.bookings where id=p_booking;
 if not found or not ((b.patient_id=auth.uid() and private.has_role('patient')) or private.admin_allowed()) then
  raise exception 'Not permitted';
 end if;
 return query
 select o.id,o.provider_id,pp.public_name,pp.gender,pp.experience_years,
  (select round(avg(r.rating),1) from public.reviews r where r.provider_id=o.provider_id and r.visible),
  (select count(*)::integer from public.bookings x where x.provider_id=o.provider_id and x.status='Completed'),
  private.cancellation_rate(o.provider_id),
  o.price_minor,o.note,o.price_minor=coalesce(b.patient_price_minor,b.price_minor),o.created_at
 from public.booking_offers o join public.provider_profiles pp on pp.id=o.provider_id
 where o.booking_id=b.id and o.status='Live' and b.status='Requested' and b.accepted_at is null
 and ((b.provider_id is null and b.open_until>now()) or (b.provider_id=o.provider_id and b.respond_by>now()))
 order by o.price_minor,6 desc nulls last,o.created_at;
end; $$;

-- 7. Choosing: instant confirmation. The exclusion constraint on bookings is the final guard.
create function public.choose_offer(p_offer uuid) returns void language plpgsql security definer set search_path='' as $$
declare o public.booking_offers; b public.bookings; standard integer; loser record;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 select * into o from public.booking_offers where id=p_offer;
 if not found then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=o.booking_id for update;
 if b.patient_id<>auth.uid() then raise exception 'Not permitted'; end if;
 select * into o from public.booking_offers where id=p_offer for update;
 if o.status<>'Live' or b.status<>'Requested' or b.accepted_at is not null
  or not coalesce((b.provider_id is null and b.open_until>now()) or (b.provider_id=o.provider_id and b.respond_by>now()),false) then
  raise exception 'This request is no longer open';
 end if;
 if not private.can_offer(o.provider_id,b.id) then
  raise exception 'This professional is no longer free. Choose another offer';
 end if;
 standard:=coalesce(b.standard_price_minor,(select price_minor from public.services where id=b.service_id));
 begin
  update public.bookings set provider_id=o.provider_id,price_minor=o.price_minor,accepted_at=now(),status='Confirmed',
   open_until=null,respond_by=null where id=b.id;
 exception when exclusion_violation then
  raise exception 'This professional is no longer free. Choose another offer';
 end;
 update public.booking_offers set status='Chosen',updated_at=now() where id=o.id;
 for loser in update public.booking_offers set status='Lost',updated_at=now()
  where booking_id=b.id and status='Live' returning id,provider_id loop
  perform private.notify(loser.provider_id,b.id,'The patient chose another offer','lost:'||loser.id);
 end loop;
 insert into public.booking_history(booking_id,old_status,new_status,old_provider,new_provider,actor,reason)
 values(b.id,'Requested','Confirmed',b.provider_id,o.provider_id,auth.uid(),
  'Chose an offer at '||private.rupees(o.price_minor)||' (standard '||private.rupees(standard)||')');
 perform private.audit('offer_chosen',b.id);
end; $$;

-- 8. No deal in time: re-post (new window, price in band) or hand to the care team.
create function public.repost_request(p_booking uuid,p_price integer) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; win timestamptz; standard integer;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or b.status<>'Requested' or b.provider_id is not null
  or b.accepted_at is not null or b.patient_price_minor is null then
  raise exception 'Not permitted';
 end if;
 if b.open_until>now() then raise exception 'This request is still open'; end if;
 standard:=coalesce(b.standard_price_minor,(select price_minor from public.services where id=b.service_id));
 if not private.price_allowed(standard,p_price) then raise exception 'Price outside the allowed range'; end if;
 win:=private.request_window(b.starts_at);
 update public.booking_offers set status='Expired',updated_at=now() where booking_id=b.id and status='Live';
 update public.bookings set open_until=win,price_minor=p_price,patient_price_minor=p_price where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,actor,reason)
 values(b.id,'Requested','Requested',auth.uid(),'Open request reposted at '||private.rupees(p_price));
 perform private.announce_open_request(b.id);
end; $$;

create function public.hand_to_care_team(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or b.status<>'Requested' or b.provider_id is not null
  or b.accepted_at is not null or b.patient_price_minor is null then
  raise exception 'Not permitted';
 end if;
 update public.booking_offers set status='Expired',updated_at=now() where booking_id=b.id and status='Live';
 update public.bookings set status='Pending Assignment',open_until=null,price_minor=coalesce(b.standard_price_minor,b.price_minor)
 where id=b.id;
 insert into public.booking_history(booking_id,old_status,new_status,actor,reason)
 values(b.id,'Requested','Pending Assignment',auth.uid(),'Patient asked the care team to choose');
end; $$;

-- Daily tidy: lapsed offers expire; requests whose visit time passed without a deal are cancelled (no fee).
create function private.tidy_open_requests() returns integer language plpgsql security definer set search_path='' as $$
declare b public.bookings; n integer:=0; k integer;
begin
 update public.booking_offers o set status='Expired',updated_at=now() from public.bookings v
 where o.booking_id=v.id and o.status='Live' and (v.status='Requested' and v.accepted_at is null
  and ((v.provider_id is null and v.open_until>now()) or (v.provider_id=o.provider_id and v.respond_by>now()))) is not true;
 get diagnostics k=row_count;
 n:=n+k;
 for b in select * from public.bookings where status='Requested' and provider_id is null and accepted_at is null
  and patient_price_minor is not null and starts_at<=now() for update loop
  update public.bookings set status='Cancelled',open_until=null where id=b.id;
  insert into public.booking_history(booking_id,old_status,new_status,actor,reason)
  values(b.id,'Requested','Cancelled',b.patient_id,'No deal before the visit time');
  n:=n+1;
 end loop;
 return n;
end; $$;

-- 9. Private requests: the short open-request timing (2 hours' notice, up to 1 hour to answer); the
-- professional may also offer a price. Care-team requests keep today's notice rule. Same body as 025
-- otherwise, plus the price fields so counter-offers use the band.
create or replace function public.request_booking(p_service uuid,p_start timestamptz,p_address text,p_area text,p_request_key uuid,p_provider uuid default null,p_gender text default null,
 p_lat double precision default null,p_lng double precision default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare svc public.services; config public.settings; new_id uuid; end_time timestamptz; deadline timestamptz; initial public.booking_status; wanted text;
 vlat double precision; vlng double precision;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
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
 if p_provider is null then
  perform private.decision_deadline(p_start); -- care-team requests keep today's notice rule
  initial:='Pending Assignment';
  deadline:=null;
 else
  deadline:=private.request_window(p_start);
  if not private.eligible(p_provider,svc.id,trim(p_area),p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes)) then
   raise exception 'Professional unavailable';
  end if;
  initial:='Requested';
 end if;
 insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,respond_by,price_minor,
  patient_price_minor,standard_price_minor,currency,request_key,gender_preference,visit_lat,visit_lng)
 values(auth.uid(),svc.id,p_provider,p_start,end_time,end_time+make_interval(mins=>config.travel_buffer_minutes),trim(p_address),trim(p_area),
  initial,deadline,svc.price_minor,case when p_provider is null then null else svc.price_minor end,svc.price_minor,
  svc.currency,p_request_key,wanted,vlat,vlng)
 returning id into new_id;
 insert into public.booking_history(booking_id,new_status,new_provider,actor,reason)
 values(new_id,initial,p_provider,auth.uid(),case when p_provider is null then 'Patient asked the care team to choose' else 'Patient chose a professional' end);
 return new_id;
end; $$;

-- 10. Notifications: posting and re-posting tell professionals directly (above), so the history trigger
-- skips them. Same body as 021 otherwise.
create or replace function private.booking_event() returns trigger language plpgsql security definer set search_path='' as $$
declare b public.bookings; tz text; patient_title text; provider_title text; previous_title text;
 new_name text; old_name text;
begin
 if new.reason like 'Course:%' or new.reason like 'Open request posted%' or new.reason like 'Open request reposted%' then
  return new;
 end if;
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

-- 11. Grants.
revoke all on function private.price_band(integer),private.price_allowed(integer,integer),private.request_window(timestamptz),
 private.is_paused(uuid),private.can_offer(uuid,uuid),private.cancellation_rate(uuid),private.announce_open_request(uuid),
 private.tidy_open_requests() from public;
revoke all on function public.post_open_request(uuid,timestamptz,text,text,uuid,integer,text,double precision,double precision),
 public.open_requests_for_me(),public.make_offer(uuid,integer,text),public.withdraw_offer(uuid),public.offers_for(uuid),
 public.choose_offer(uuid),public.repost_request(uuid,integer),public.hand_to_care_team(uuid) from public;
grant execute on function public.post_open_request(uuid,timestamptz,text,text,uuid,integer,text,double precision,double precision),
 public.open_requests_for_me(),public.make_offer(uuid,integer,text),public.withdraw_offer(uuid),public.offers_for(uuid),
 public.choose_offer(uuid),public.repost_request(uuid,integer),public.hand_to_care_team(uuid) to authenticated;
grant execute on function private.tidy_open_requests() to careathome_auth,service_role;
