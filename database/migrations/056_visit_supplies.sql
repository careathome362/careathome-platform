-- Supplies used in a visit (stitches, diapers, dressings...): a direct deal between the patient and the professional.
-- The professional lists what they used, the patient approves or questions each item, and the patient pays one
-- bill (visit + items) directly. Commission stays on the visit price only: payments.amount_minor is still the
-- visit price, the items go in payments.supplies_minor.
-- Guards: an admin price guide flags items above the usual price, and bills where items outweigh the visit
-- (a way to dodge commission) show up for the admin. Medicines are not sold through the app.

-- 1. What the patient says at booking, and the professional's estimate.
alter table public.bookings
 add column own_supplies boolean not null default false,
 add column supplies_note text check(supplies_note is null or length(supplies_note) between 1 and 300),
 add column supplies_estimate_minor integer check(supplies_estimate_minor is null or supplies_estimate_minor between 100 and 5000000);
alter table public.booking_offers
 add column supplies_minor integer check(supplies_minor is null or supplies_minor between 100 and 5000000);
alter table public.payments
 add column supplies_minor integer not null default 0 check(supplies_minor between 0 and 150000000);

-- 2. The price guide (admin), seeded with common supplies at typical Pakistani prices (a guide, not a price list).
create table private.supply_guide (
 id uuid primary key default gen_random_uuid(),
 name text not null check(length(name) between 2 and 80),
 min_minor integer not null check(min_minor between 100 and 5000000),
 max_minor integer not null check(max_minor between 100 and 5000000),
 active boolean not null default true,
 updated_at timestamptz not null default now(),
 check(max_minor>=min_minor)
);
create unique index supply_guide_name on private.supply_guide(lower(name));
alter table private.supply_guide enable row level security;
insert into private.supply_guide(name,min_minor,max_minor) values
 ('Disposable gloves (pair)',2000,6000),
 ('Face mask',1000,4000),
 ('Syringe',1500,6000),
 ('Gauze and bandage',5000,25000),
 ('Surgical tape',5000,20000),
 ('Cotton roll',8000,25000),
 ('Dressing kit',15000,50000),
 ('Antiseptic solution',10000,40000),
 ('Stitches (suture pack)',20000,90000),
 ('IV cannula',8000,30000),
 ('IV drip set',10000,30000),
 ('Urine bag',8000,25000),
 ('Urinary catheter',15000,60000),
 ('Adult diaper',6000,15000),
 ('Underpad (bed sheet)',4000,12000);

-- 3. The items used in a visit.
create table private.visit_supplies (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.bookings(id),
 provider_id uuid not null references public.provider_profiles(id),
 guide_id uuid references private.supply_guide(id),
 name text not null check(length(name) between 2 and 80),
 quantity integer not null check(quantity between 1 and 50),
 unit_price_minor integer not null check(unit_price_minor between 100 and 5000000),
 above_guide boolean not null default false,
 status text not null default 'Pending' check(status in ('Pending','Approved','Questioned','Removed')),
 agreed_in_person boolean not null default false,
 question text check(question is null or length(question) between 3 and 300),
 created_at timestamptz not null default now(),
 decided_at timestamptz
);
create index visit_supplies_booking on private.visit_supplies(booking_id,status);
alter table private.visit_supplies enable row level security;

-- What the patient owes for supplies (items not removed or questioned).
create function private.supplies_due(p_booking uuid) returns integer
language sql stable security definer set search_path='' as $$
 select coalesce(sum(quantity*unit_price_minor),0)::integer from private.visit_supplies
 where booking_id=p_booking and status in ('Pending','Approved');
$$;
-- Items can change only until the visit is paid, and not after the patient has said they paid.
create function private.supplies_open(p_booking uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select not private.paid_elsewhere(p_booking) and not exists(select 1 from public.payments p where p.id=private.current_payment(p_booking)
  and (p.status in ('Paid','Refunded') or (p.status='Pending' and p.patient_paid_at is not null)));
$$;
revoke all on function private.supplies_due(uuid),private.supplies_open(uuid) from public;

-- 4. Patient: "I have my own supplies" (and what they have), any time before the visit starts.
create function public.set_supplies_preference(p_booking uuid,p_own boolean,p_note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; n text:=nullif(trim(coalesce(p_note,'')),'');
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() then raise exception 'Not permitted'; end if;
 if b.status not in ('Requested','Pending Assignment','Confirmed','Reassignment Required') then
  raise exception 'You can change this before the visit starts';
 end if;
 if n is not null and length(n)>300 then raise exception 'Keep the supplies note under 300 characters'; end if;
 update public.bookings set own_supplies=coalesce(p_own,false),supplies_note=n where id=b.id;
end; $$;

-- 5. Professional: a supplies estimate, on their offer or on a visit assigned to them (before it starts).
create function public.set_supplies_estimate(p_booking uuid,p_amount integer) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; amt integer:=nullif(p_amount,0); who text;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 if amt is not null and (amt<100 or amt>5000000 or amt%100<>0) then raise exception 'Enter a supplies estimate up to Rs 50,000'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found then raise exception 'Not permitted'; end if;
 if b.provider_id=auth.uid() and b.status in ('Requested','Confirmed') then
  update public.bookings set supplies_estimate_minor=amt where id=b.id;
  if amt is not null and b.accepted_at is not null then
   select split_part(public_name,' ',1) into who from public.provider_profiles where id=auth.uid();
   perform private.notify(b.patient_id,b.id,coalesce(who,'Your professional')||' expects supplies of about '||private.rupees(amt)||' for this visit',
    'supplies-estimate:'||b.id||':'||amt);
  end if;
 elsif exists(select 1 from public.booking_offers where booking_id=b.id and provider_id=auth.uid() and status='Live') then
  update public.booking_offers set supplies_minor=amt,updated_at=now() where booking_id=b.id and provider_id=auth.uid() and status='Live';
 else
  raise exception 'Not permitted';
 end if;
end; $$;

-- Offer and accept with an optional estimate, in one step (the forms call these).
create function public.offer_visit(p_booking uuid,p_price integer,p_note text default null,p_supplies integer default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare oid uuid;
begin
 oid:=public.make_offer(p_booking,p_price,p_note);
 if p_supplies is not null and p_supplies<>0 and (p_supplies<100 or p_supplies>5000000 or p_supplies%100<>0) then
  raise exception 'Enter a supplies estimate up to Rs 50,000';
 end if;
 update public.booking_offers set supplies_minor=nullif(p_supplies,0) where id=oid;
 return oid;
end; $$;
create function public.accept_visit(p_booking uuid,p_supplies integer default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform public.accept_booking(p_booking);
 if coalesce(p_supplies,0)<>0 then perform public.set_supplies_estimate(p_booking,p_supplies); end if;
end; $$;

-- The chosen offer's estimate becomes the visit's.
create function private.offer_supplies_carry() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.status='Chosen' and old.status is distinct from 'Chosen' then
  update public.bookings set supplies_estimate_minor=new.supplies_minor where id=new.booking_id;
 end if;
 return new;
end; $$;
revoke all on function private.offer_supplies_carry() from public;
create trigger booking_offers_supplies after update of status on public.booking_offers
 for each row execute function private.offer_supplies_carry();

-- 6. Professional: add, remove or mark items agreed in person (from the visit's start until it is paid).
create function public.add_supply(p_booking uuid,p_name text,p_quantity integer,p_unit_price integer,
 p_guide uuid default null,p_in_person boolean default false) returns uuid
language plpgsql security definer set search_path='' as $$
declare b public.bookings; g private.supply_guide; nm text:=regexp_replace(trim(coalesce(p_name,'')),'\s+',' ','g'); result uuid; who text;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.provider_id<>auth.uid() or b.accepted_at is null then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'You can add items once the visit has started'; end if;
 if not private.supplies_open(b.id) then raise exception 'This visit is already paid. Agree any extra items with the patient directly'; end if;
 if p_guide is not null then
  select * into g from private.supply_guide where id=p_guide and active;
  if not found then raise exception 'Choose an item from the list or type its name'; end if;
  if nm='' then nm:=g.name; end if;
 else
  select * into g from private.supply_guide where lower(name)=lower(nm) and active;
 end if;
 if length(nm) not between 2 and 80 then raise exception 'Enter the item name'; end if;
 if nm ~* '\m(tablets?|capsules?|syrups?|antibiotics?|painkillers?|medicines?|medication|drops)\M' then
  raise exception 'Medicines are not sold through CareAtHome. List supplies only';
 end if;
 if p_quantity is null or p_quantity not between 1 and 50 then raise exception 'Enter a quantity from 1 to 50'; end if;
 if p_unit_price is null or p_unit_price not between 100 and 5000000 or p_unit_price%100<>0 then
  raise exception 'Enter a price from Rs 1 to Rs 50,000';
 end if;
 if (select count(*) from private.visit_supplies where booking_id=b.id and status<>'Removed')>=30 then
  raise exception 'A visit can list up to 30 items';
 end if;
 insert into private.visit_supplies(booking_id,provider_id,guide_id,name,quantity,unit_price_minor,above_guide,status,agreed_in_person,decided_at)
 values(b.id,auth.uid(),g.id,nm,p_quantity,p_unit_price,coalesce(p_unit_price>g.max_minor,false),
  case when coalesce(p_in_person,false) then 'Approved' else 'Pending' end,coalesce(p_in_person,false),
  case when coalesce(p_in_person,false) then now() end)
 returning id into result;
 select split_part(public_name,' ',1) into who from public.provider_profiles where id=auth.uid();
 -- One reminder a minute at most, however many items are added.
 perform private.notify(b.patient_id,b.id,coalesce(who,'Your professional')||' added items used in your visit. Check and approve them',
  'supplies:'||b.id||':'||to_char(now(),'YYYYMMDDHH24MI'));
 perform private.audit('supply_added',result);
 return result;
end; $$;

create function public.remove_supply(p_item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare s private.visit_supplies;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into s from private.visit_supplies where id=p_item and provider_id=auth.uid() and status<>'Removed' for update;
 if not found then raise exception 'Not permitted'; end if;
 if not private.supplies_open(s.booking_id) then raise exception 'This visit is already paid'; end if;
 update private.visit_supplies set status='Removed',decided_at=now() where id=s.id;
 perform private.audit('supply_removed',s.id);
end; $$;

create function public.agree_supply_in_person(p_item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare s private.visit_supplies;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into s from private.visit_supplies where id=p_item and provider_id=auth.uid() and status='Pending' for update;
 if not found then raise exception 'Not permitted'; end if;
 if not private.supplies_open(s.booking_id) then raise exception 'This visit is already paid'; end if;
 update private.visit_supplies set status='Approved',agreed_in_person=true,decided_at=now() where id=s.id;
 perform private.audit('supply_agreed_in_person',s.id);
end; $$;

-- 7. Patient: approve all items, or question one.
create function public.approve_supplies(p_booking uuid) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() then raise exception 'Not permitted'; end if;
 if not private.supplies_open(b.id) then raise exception 'This visit is already paid'; end if;
 update private.visit_supplies set status='Approved',question=null,decided_at=now()
 where booking_id=b.id and status in ('Pending','Questioned');
 perform private.audit('supplies_approved',b.id);
end; $$;

create function public.question_supply(p_item uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare s private.visit_supplies; b public.bookings; r text:=trim(coalesce(p_reason,''));
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into s from private.visit_supplies where id=p_item and status in ('Pending','Approved') for update;
 if not found then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=s.booking_id;
 if b.patient_id<>auth.uid() then raise exception 'Not permitted'; end if;
 if not private.supplies_open(b.id) then raise exception 'This visit is already paid'; end if;
 if length(r) not between 3 and 300 then raise exception 'Say briefly what is wrong with this item'; end if;
 update private.visit_supplies set status='Questioned',question=r,decided_at=now() where id=s.id;
 perform private.notify(s.provider_id,b.id,
  (select split_part(name,' ',1) from public.profiles where id=b.patient_id)||' questioned "'||s.name||'": '||left(r,120),
  'supply-question:'||s.id||':'||to_char(now(),'YYYYMMDDHH24MISS'));
 perform private.audit('supply_questioned',s.id);
end; $$;

-- 8. Reading: the visit's items (patient, its professional, admins) and the price guide.
create function public.visit_supplies(p_booking uuid)
returns table(id uuid,name text,quantity integer,unit_price_minor integer,total_minor integer,status text,
 agreed_in_person boolean,question text,above_guide boolean,guide_max_minor integer,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare b public.bookings;
begin
 select * into b from public.bookings x where x.id=p_booking;
 if not found or not private.active_user() or not (b.patient_id=auth.uid() or b.provider_id=auth.uid() or private.admin_allowed()) then
  raise exception 'Not permitted';
 end if;
 return query select s.id,s.name,s.quantity,s.unit_price_minor,s.quantity*s.unit_price_minor,s.status,s.agreed_in_person,s.question,
  s.above_guide,g.max_minor,s.created_at
 from private.visit_supplies s left join private.supply_guide g on g.id=s.guide_id
 where s.booking_id=b.id and s.status<>'Removed' order by s.created_at;
end; $$;

create function public.supply_guide()
returns table(id uuid,name text,min_minor integer,max_minor integer,active boolean)
language sql stable security definer set search_path='' as $$
 select g.id,g.name,g.min_minor,g.max_minor,g.active from private.supply_guide g
 where private.active_user() and (g.active or private.admin_allowed()) order by g.name;
$$;

-- 9. Admin: the price guide and the supplies board.
create function public.save_supply_guide(p_id uuid,p_name text,p_min integer,p_max integer,p_active boolean default true) returns uuid
language plpgsql security definer set search_path='' as $$
declare nm text:=regexp_replace(trim(coalesce(p_name,'')),'\s+',' ','g'); result uuid;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(nm) not between 2 and 80 then raise exception 'Enter the item name'; end if;
 if p_min is null or p_max is null or p_min not between 100 and 5000000 or p_max not between 100 and 5000000 or p_max<p_min then
  raise exception 'Enter a usual price range from Rs 1 to Rs 50,000';
 end if;
 if exists(select 1 from private.supply_guide where lower(name)=lower(nm) and id is distinct from p_id) then
  raise exception 'This item is already in the guide';
 end if;
 if p_id is null then
  insert into private.supply_guide(name,min_minor,max_minor,active) values(nm,p_min,p_max,coalesce(p_active,true)) returning id into result;
 else
  update private.supply_guide set name=nm,min_minor=p_min,max_minor=p_max,active=coalesce(p_active,true),updated_at=now()
  where id=p_id returning id into result;
  if result is null then raise exception 'Not permitted'; end if;
 end if;
 perform private.audit('supply_guide_saved',result);
 return result;
end; $$;

-- Visits with supplies in the last 90 days, flagged ones first: items above the usual price, items questioned,
-- or items costing more than the visit itself.
create function public.supplies_board()
returns table(booking_id uuid,starts_at timestamptz,professional text,provider_id uuid,patient_first_name text,visit_minor integer,
 supplies_minor integer,items integer,above_guide integer,questioned integer,heavy boolean,paid boolean)
language sql stable security definer set search_path='' as $$
 select b.id,b.starts_at,pp.public_name,b.provider_id,split_part(trim(p.name),' ',1),b.price_minor,
  sum(s.quantity*s.unit_price_minor)::integer,count(*)::integer,count(*) filter(where s.above_guide)::integer,
  count(*) filter(where s.status='Questioned')::integer,sum(s.quantity*s.unit_price_minor)>b.price_minor,
  exists(select 1 from public.payments x where x.booking_id=b.id and x.status='Paid')
 from private.visit_supplies s
 join public.bookings b on b.id=s.booking_id
 join public.provider_profiles pp on pp.id=b.provider_id
 join public.profiles p on p.id=b.patient_id
 where private.admin_allowed() and s.status<>'Removed' and s.created_at>now()-interval '90 days'
 group by b.id,pp.public_name,p.name
 order by (count(*) filter(where s.above_guide or s.status='Questioned')>0 or sum(s.quantity*s.unit_price_minor)>b.price_minor) desc,
  b.starts_at desc
 limit 200;
$$;

-- 10. Payment: one bill. "I've paid" approves the items the patient has seen; "Received" needs them approved.
create or replace function public.mark_paid(p_booking uuid,p_method text,p_reference text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; ref text:='DIRECT-'||gen_random_uuid();
 r text:=nullif(trim(coalesce(p_reference,'')),''); items integer;
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or b.accepted_at is null then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'You can pay once the visit has started'; end if;
 if p_method is null or p_method not in ('Easypaisa','JazzCash','Bank transfer','Cash') then raise exception 'Choose how you paid'; end if;
 if r is not null and length(r) not between 3 and 60 then raise exception 'Check the transaction ID'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if exists(select 1 from private.visit_supplies where booking_id=b.id and status='Questioned') then
  raise exception 'Sort out the questioned items with your professional first';
 end if;
 update private.visit_supplies set status='Approved',decided_at=now() where booking_id=b.id and status='Pending';
 items:=private.supplies_due(b.id);
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,supplies_minor,currency,method,reference,status,environment,patient_paid_at,patient_method,patient_reference)
  values(b.id,b.patient_id,b.price_minor,items,b.currency,p_method,ref,'Pending','offline',now(),p_method,r) returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,supplies_minor=items,currency=b.currency,method=p_method,environment='offline',status='Pending',
   patient_paid_at=now(),patient_method=p_method,patient_reference=r,updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Patient paid',auth.uid());
 perform private.notify(b.provider_id,b.id,
  (select split_part(name,' ',1) from public.profiles where id=b.patient_id)||' says they paid '||private.rupees(b.price_minor+items)||' by '||p_method||'. Confirm when you receive it',
  'payment:'||pay.id||':patient-paid');
 perform private.audit('payment_marked_paid',pay.id);
end; $$;

create or replace function public.confirm_received(p_booking uuid,p_method text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; m text; ref text:='DIRECT-'||gen_random_uuid(); items integer;
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.provider_id<>auth.uid() or b.accepted_at is null then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'You can confirm payment once the visit has started'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if exists(select 1 from private.visit_supplies where booking_id=b.id and status='Questioned') then
  raise exception 'The patient questioned an item. Remove it or talk to them first';
 end if;
 if exists(select 1 from private.visit_supplies where booking_id=b.id and status='Pending') then
  raise exception 'Ask the patient to approve the items used, or mark them agreed in person';
 end if;
 m:=coalesce(nullif(p_method,''),pay.patient_method,'Cash');
 if m not in ('Easypaisa','JazzCash','Bank transfer','Cash') then raise exception 'Choose how you were paid'; end if;
 items:=private.supplies_due(b.id);
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,supplies_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,items,b.currency,m,ref,'Pending','offline') returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,supplies_minor=items,currency=b.currency,method=m,environment='offline',updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 perform private.record_payment(pay.id,m,'offline',coalesce(pay.patient_reference,pay.reference),auth.uid());
end; $$;

drop function public.pay_details(uuid);
create function public.pay_details(p_booking uuid)
returns table(method text,account_title text,account_number text,amount_minor integer,currency text,professional text,
 visit_minor integer,supplies_minor integer)
language plpgsql security definer set search_path='' as $$
declare b public.bookings; items integer;
begin
 select * into b from public.bookings where id=p_booking;
 if not found or b.patient_id<>auth.uid() or b.accepted_at is null or not private.active_user()
  or b.status not in ('In Progress','Completed') then raise exception 'Not permitted'; end if;
 items:=private.supplies_due(b.id);
 return query select a.method,a.account_title,a.account_number,b.price_minor+items,b.currency,pp.public_name,b.price_minor,items
 from public.provider_profiles pp left join public.payout_accounts a on a.provider_id=pp.id where pp.id=b.provider_id;
end; $$;

-- 11. Offer and request lists carry the supplies details.
drop function public.offers_for(uuid);
create function public.offers_for(p_booking uuid)
returns table(offer_id uuid,provider_id uuid,public_name text,gender text,experience_years integer,rating numeric,completed integer,
 cancellation_rate integer,price_minor integer,note text,accepted_patient_price boolean,created_at timestamptz,supplies_minor integer)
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
  o.price_minor,o.note,o.price_minor=coalesce(b.patient_price_minor,b.price_minor),o.created_at,o.supplies_minor
 from public.booking_offers o join public.provider_profiles pp on pp.id=o.provider_id
 where o.booking_id=b.id and o.status='Live' and b.status='Requested' and b.accepted_at is null
 and ((b.provider_id is null and b.open_until>now()) or (b.provider_id=o.provider_id and b.respond_by>now()))
 order by o.price_minor,6 desc nulls last,o.created_at;
end; $$;

drop function public.open_requests_for_me();
create function public.open_requests_for_me()
returns table(booking_id uuid,service_name text,area text,starts_at timestamptz,duration_minutes integer,patient_first_name text,
 patient_price_minor integer,standard_price_minor integer,band_min_minor integer,band_max_minor integer,urgent boolean,
 open_until timestamptz,gender_preference text,private_request boolean,my_offer_minor integer,my_offer_note text,
 own_supplies boolean,supplies_note text,my_supplies_minor integer)
language sql stable security definer set search_path='' as $$
 select b.id,s.name,b.area,b.starts_at,s.duration_minutes,split_part(trim(p.name),' ',1),
  coalesce(b.patient_price_minor,b.price_minor),coalesce(b.standard_price_minor,s.price_minor),band.min_minor,band.max_minor,
  b.starts_at<now()+interval '6 hours',coalesce(b.open_until,b.respond_by),b.gender_preference,b.provider_id is not null,
  o.price_minor,o.note,b.own_supplies,b.supplies_note,o.supplies_minor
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

drop function public.provider_requests(uuid);
create function public.provider_requests(p_booking uuid default null)
returns table(id uuid,service_name text,duration_minutes integer,price_minor integer,currency text,starts_at timestamptz,
 ends_at timestamptz,area text,patient_label text,respond_by timestamptz,course_id uuid,own_supplies boolean,supplies_note text)
language sql stable security definer set search_path='' as $$
 select b.id,s.name,s.duration_minutes,b.price_minor,b.currency,b.starts_at,b.ends_at,b.area,
  split_part(trim(p.name),' ',1)||case when split_part(trim(p.name),' ',2)<>''
   then ' '||upper(left(split_part(trim(p.name),' ',2),1))||'.' else '' end,
  b.respond_by,b.course_id,b.own_supplies,b.supplies_note
 from public.bookings b join public.services s on s.id=b.service_id join public.profiles p on p.id=b.patient_id
 where private.has_role('provider') and b.provider_id=auth.uid() and b.status='Requested' and b.accepted_at is null
 and b.respond_by>now() and (p_booking is null or b.id=p_booking)
 order by b.respond_by,b.starts_at;
$$;

-- 12. Grants.
revoke all on function public.set_supplies_preference(uuid,boolean,text),public.set_supplies_estimate(uuid,integer),
 public.offer_visit(uuid,integer,text,integer),public.accept_visit(uuid,integer),
 public.add_supply(uuid,text,integer,integer,uuid,boolean),public.remove_supply(uuid),public.agree_supply_in_person(uuid),
 public.approve_supplies(uuid),public.question_supply(uuid,text),public.visit_supplies(uuid),public.supply_guide(),
 public.save_supply_guide(uuid,text,integer,integer,boolean),public.supplies_board(),public.pay_details(uuid),
 public.offers_for(uuid),public.open_requests_for_me(),public.provider_requests(uuid) from public;
grant execute on function public.set_supplies_preference(uuid,boolean,text),public.set_supplies_estimate(uuid,integer),
 public.offer_visit(uuid,integer,text,integer),public.accept_visit(uuid,integer),
 public.add_supply(uuid,text,integer,integer,uuid,boolean),public.remove_supply(uuid),public.agree_supply_in_person(uuid),
 public.approve_supplies(uuid),public.question_supply(uuid,text),public.visit_supplies(uuid),public.supply_guide(),
 public.save_supply_guide(uuid,text,integer,integer,boolean),public.supplies_board(),public.pay_details(uuid),
 public.offers_for(uuid),public.open_requests_for_me(),public.provider_requests(uuid) to authenticated;
