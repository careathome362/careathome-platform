-- Payments, earnings and payouts (roadmap 1.5; delivers optional FR-055). Patients pay through
-- CareAtHome — online (card, JazzCash, Easypaisa, Raast; demo until merchant accounts exist) or in
-- cash recorded by the professional. Owner's decision: no commission during the launch period (0%).

alter table public.settings add column commission_percent numeric(4,2) not null default 0 check(commission_percent between 0 and 50);
alter table public.bookings add column commission_percent numeric(4,2) not null default 0 check(commission_percent between 0 and 50);

-- Each new booking keeps the commission in force when it was booked.
create function private.snapshot_commission() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.commission_percent:=coalesce((select commission_percent from public.settings where id),0);
 return new;
end; $$;
revoke all on function private.snapshot_commission() from public;
create trigger bookings_commission before insert on public.bookings for each row execute function private.snapshot_commission();

alter table public.payments
 add constraint payments_method check(method in ('Local simulation','Cash','Card','JazzCash','Easypaisa','Raast')),
 add column environment text not null default 'demo' check(environment in ('demo','sandbox','live','offline')),
 add column provider_reference text,
 add column collected_by uuid references public.profiles(id),
 add column paid_at timestamptz,
 add column refunded_at timestamptz,
 add column refund_note text check(refund_note is null or length(refund_note) between 3 and 500),
 add column receipt_number text unique;
-- The visit's accepted professional sees that visit's payment (for the cash button and receipts).
create policy payments_provider_read on public.payments for select to authenticated using(private.active_user() and exists(
 select 1 from public.bookings b where b.id=booking_id and b.provider_id=auth.uid() and b.accepted_at is not null));

create table public.payouts (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.provider_profiles(id),
 amount_minor integer not null check(amount_minor>0),
 method text not null check(method in ('Bank transfer','JazzCash','Easypaisa','Raast')),
 reference text not null check(length(reference) between 3 and 100),
 account_title text not null,
 account_last4 text not null,
 created_by uuid not null references public.profiles(id),
 paid_at timestamptz not null default now()
);
create table public.earnings (
 id uuid primary key default gen_random_uuid(),
 booking_id uuid not null references public.bookings(id),
 provider_id uuid not null references public.provider_profiles(id),
 payment_id uuid not null references public.payments(id),
 kind text not null check(kind in ('earning','reversal')),
 gross_minor integer not null,
 commission_percent numeric(4,2) not null,
 commission_minor integer not null,
 net_minor integer not null,
 held_by text not null check(held_by in ('professional','careathome')),
 payout_id uuid references public.payouts(id),
 created_at timestamptz not null default now(),
 unique(payment_id,kind)
);
create index earnings_open on public.earnings(provider_id) where payout_id is null;
create table public.payout_accounts (
 provider_id uuid primary key references public.provider_profiles(id),
 method text not null check(method in ('Bank transfer','JazzCash','Easypaisa','Raast')),
 account_title text not null check(length(account_title) between 2 and 100),
 account_number text not null,
 updated_at timestamptz not null default now()
);
create table private.receipt_counters (year integer primary key, last integer not null);
alter table public.earnings enable row level security;
alter table public.payouts enable row level security;
alter table public.payout_accounts enable row level security;
revoke all on public.earnings,public.payouts,public.payout_accounts from public,anon,authenticated;
grant select on public.earnings,public.payouts to authenticated;
create policy earnings_read on public.earnings for select to authenticated using(private.active_user() and (provider_id=auth.uid() or private.has_role('admin')));
create policy payouts_read on public.payouts for select to authenticated using(private.active_user() and (provider_id=auth.uid() or private.has_role('admin')));

create function private.rupees(p_minor integer) returns text language sql immutable set search_path='' as $$
 select 'Rs '||to_char(round(p_minor/100.0),'FM999,999,990');
$$;
create function private.next_receipt() returns text language plpgsql security definer set search_path='' as $$
declare y integer:=extract(year from now())::integer; n integer;
begin
 insert into private.receipt_counters(year,last) values(y,1) on conflict(year) do update set last=private.receipt_counters.last+1 returning last into n;
 return 'CAH-'||y||'-'||lpad(n::text,6,'0');
end; $$;

-- The one place a payment becomes Paid: receipt, history, the professional's earning, notifications.
create function private.record_payment(p_payment uuid,p_method text,p_environment text,p_reference text,p_actor uuid)
returns void language plpgsql security definer set search_path='' as $$
declare pay public.payments; b public.bookings; receipt text; comm integer;
begin
 select * into pay from public.payments where id=p_payment for update;
 if not found then raise exception 'Not permitted'; end if;
 if pay.status='Paid' then return; end if;
 if pay.status='Refunded' then raise exception 'This visit is already paid'; end if;
 select * into b from public.bookings where id=pay.booking_id;
 receipt:=private.next_receipt();
 update public.payments set status='Paid',method=p_method,environment=p_environment,provider_reference=p_reference,paid_at=now(),
  receipt_number=receipt,collected_by=case when p_method='Cash' then p_actor end,updated_at=now() where id=pay.id;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Paid',coalesce(p_actor,b.patient_id));
 if b.provider_id is not null then
  comm:=round(pay.amount_minor*b.commission_percent/100);
  insert into public.earnings(booking_id,provider_id,payment_id,kind,gross_minor,commission_percent,commission_minor,net_minor,held_by)
  values(b.id,b.provider_id,pay.id,'earning',pay.amount_minor,b.commission_percent,comm,pay.amount_minor-comm,
   case when p_method='Cash' then 'professional' else 'careathome' end);
  perform private.notify(b.provider_id,b.id,'Payment recorded for your visit: '||private.rupees(pay.amount_minor),'payment:'||pay.id||':earning');
 end if;
 perform private.notify(b.patient_id,b.id,'Payment received · receipt '||receipt,'payment:'||pay.id||':paid');
 perform private.audit('payment_recorded',pay.id);
end; $$;

-- A refund reverses the earning; if it was already paid out the reversal is carried into the next payout.
create function private.reverse_earning(p_payment uuid) returns void language plpgsql security definer set search_path='' as $$
declare e public.earnings;
begin
 select * into e from public.earnings where payment_id=p_payment and kind='earning';
 if not found or exists(select 1 from public.earnings where payment_id=p_payment and kind='reversal') then return; end if;
 insert into public.earnings(booking_id,provider_id,payment_id,kind,gross_minor,commission_percent,commission_minor,net_minor,held_by)
 values(e.booking_id,e.provider_id,e.payment_id,'reversal',-e.gross_minor,e.commission_percent,-e.commission_minor,-e.net_minor,e.held_by);
 perform private.notify(e.provider_id,e.booking_id,'A payment for your visit was refunded: '||private.rupees(e.gross_minor),'payment:'||p_payment||':reversal');
end; $$;
revoke all on function private.rupees(integer),private.next_receipt(),private.record_payment(uuid,text,text,text,uuid),private.reverse_earning(uuid) from public;

create function private.paid_elsewhere(p_booking uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.gateway_payments g where g.booking_id=p_booking and g.status in ('Paid','Partially refunded','Refunded'));
$$;
revoke all on function private.paid_elsewhere(uuid) from public;

-- An online attempt through the demo checkout (until a merchant account switches the method on).
create function public.start_payment(p_booking uuid,p_method text) returns uuid language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments;
begin
 if not private.has_role('patient') then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or p_method is null or p_method not in ('Card','JazzCash','Easypaisa','Raast') then raise exception 'Not permitted'; end if;
 if b.status not in ('Confirmed','In Progress','Completed') then raise exception 'Payment opens once the visit is confirmed'; end if;
 select * into pay from public.payments where booking_id=b.id for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,b.currency,p_method,'PAY-'||gen_random_uuid(),'Pending','demo') returning * into pay;
 else
  update public.payments set method=p_method,environment='demo',reference='PAY-'||gen_random_uuid(),status='Pending',updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Pending',auth.uid());
 return pay.id;
end; $$;

create function public.finish_demo_payment(p_payment uuid,p_approved boolean) returns void language plpgsql security definer set search_path='' as $$
declare pay public.payments;
begin
 select * into pay from public.payments where id=p_payment for update;
 if not found or pay.patient_id<>auth.uid() or pay.environment<>'demo' or not private.has_role('patient') then raise exception 'Not permitted'; end if;
 if pay.status='Paid' then return; end if;
 if pay.status<>'Pending' then raise exception 'Not permitted'; end if;
 if coalesce(p_approved,false) then
  perform private.record_payment(pay.id,pay.method,'demo','DEMO-'||left(gen_random_uuid()::text,8),auth.uid());
 else
  update public.payments set status='Failed',updated_at=now() where id=pay.id;
  insert into public.payment_history(payment_id,status,actor) values(pay.id,'Failed',auth.uid());
 end if;
end; $$;

-- The visit's professional records the full price received in cash, after the visit starts.
create function public.record_cash(p_booking uuid) returns void language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; ref text:='CASH-'||gen_random_uuid();
begin
 select * into b from public.bookings where id=p_booking for update;
 if not found or not (private.has_role('provider') and b.provider_id=auth.uid() and b.accepted_at is not null) then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'Record cash after the visit starts'; end if;
 select * into pay from public.payments where booking_id=b.id for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,b.currency,'Cash',ref,'Pending','offline') returning * into pay;
 else
  update public.payments set method='Cash',environment='offline',reference=ref,status='Pending',updated_at=now() where id=pay.id returning * into pay;
 end if;
 perform private.record_payment(pay.id,'Cash','offline',ref,auth.uid());
end; $$;

drop function public.refund_payment(uuid);
create function public.refund_payment(p_payment uuid,p_note text) returns void language plpgsql security definer set search_path='' as $$
declare pay public.payments;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select * into pay from public.payments where id=p_payment for update;
 if not found or pay.status<>'Paid' then raise exception 'Not permitted'; end if;
 if pay.method='Card' and pay.environment in ('sandbox','live') then raise exception 'Refund card payments in the Safepay dashboard'; end if;
 if length(trim(coalesce(p_note,''))) not between 3 and 500 then raise exception 'Reason is required'; end if;
 update public.payments set status='Refunded',refunded_at=now(),refund_note=trim(p_note),updated_at=now() where id=pay.id;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Refunded',auth.uid());
 perform private.reverse_earning(pay.id);
 perform private.notify(pay.patient_id,pay.booking_id,'Your payment was refunded · receipt '||pay.receipt_number,'payment:'||pay.id||':refunded');
 perform private.audit('payment_refunded',pay.id);
end; $$;

-- The old simulation call now goes through the demo checkout, so its payments reach the ledger.
create or replace function public.simulate_payment(p_booking uuid,p_outcome text) returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.payments; pid uuid;
begin
 if p_outcome is null or p_outcome not in ('Paid','Failed') then raise exception 'Not permitted'; end if;
 select * into existing from public.payments where booking_id=p_booking;
 if existing.status in ('Paid','Refunded') then return existing.id; end if;
 pid:=public.start_payment(p_booking,'Card');
 perform public.finish_demo_payment(pid,p_outcome='Paid');
 return pid;
end; $$;

create function public.payout_balances()
returns table(provider_id uuid,provider_name text,owed_minor bigint,open_entries bigint,has_account boolean,last_payout_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 return query
 select p.id,p.public_name,
  coalesce(sum(case when e.held_by='careathome' then e.net_minor else -e.commission_minor end),0)::bigint,
  count(e.id),
  exists(select 1 from public.payout_accounts a where a.provider_id=p.id),
  (select max(o.paid_at) from public.payouts o where o.provider_id=p.id)
 from public.provider_profiles p join public.earnings e on e.provider_id=p.id and e.payout_id is null
 group by p.id,p.public_name
 order by 3 desc;
end; $$;

create function public.record_payout(p_provider uuid,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
declare acct public.payout_accounts; owed bigint; out_id uuid;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_reference,''))) not between 3 and 100 then raise exception 'Enter the payout reference'; end if;
 select * into acct from public.payout_accounts where provider_id=p_provider;
 if not found then raise exception 'The professional has not added a payout account'; end if;
 perform 1 from public.earnings where provider_id=p_provider and payout_id is null for update;
 select coalesce(sum(case when held_by='careathome' then net_minor else -commission_minor end),0) into owed
 from public.earnings where provider_id=p_provider and payout_id is null;
 if owed<=0 then raise exception 'Nothing is owed to this professional'; end if;
 insert into public.payouts(provider_id,amount_minor,method,reference,account_title,account_last4,created_by)
 values(p_provider,owed,acct.method,trim(p_reference),acct.account_title,right(acct.account_number,4),auth.uid()) returning id into out_id;
 update public.earnings set payout_id=out_id where provider_id=p_provider and payout_id is null;
 perform private.notify(p_provider,null,'Payout sent: '||private.rupees(owed::integer)||' · reference '||trim(p_reference),'payout:'||out_id);
 perform private.audit('payout_recorded',out_id);
 return out_id;
end; $$;

create function public.save_payout_account(p_method text,p_title text,p_number text) returns void language plpgsql security definer set search_path='' as $$
declare n text:=upper(regexp_replace(coalesce(p_number,''),'[\s-]','','g'));
 iban boolean:=n ~ '^PK[0-9]{2}[A-Z]{4}[0-9A-Z]{16}$'; mobile boolean:=n ~ '^03[0-9]{9}$';
begin
 if not private.has_role('provider') then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_title,''))) not between 2 and 100 or not (
  (p_method='Bank transfer' and iban) or (p_method in ('JazzCash','Easypaisa') and mobile) or (p_method='Raast' and (iban or mobile))) then
  raise exception 'Check the payout account details';
 end if;
 insert into public.payout_accounts(provider_id,method,account_title,account_number) values(auth.uid(),p_method,trim(p_title),n)
 on conflict(provider_id) do update set method=excluded.method,account_title=excluded.account_title,account_number=excluded.account_number,updated_at=now();
end; $$;

create function public.my_payout_account() returns table(method text,account_title text,account_masked text)
language sql stable security definer set search_path='' as $$
 select a.method,a.account_title,repeat('•',greatest(length(a.account_number)-4,0))||right(a.account_number,4)
 from public.payout_accounts a where a.provider_id=auth.uid() and private.has_role('provider');
$$;

create function public.payout_account_for(p_provider uuid) returns table(method text,account_title text,account_number text)
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 perform private.audit('payout_account_viewed',p_provider);
 return query select a.method,a.account_title,a.account_number from public.payout_accounts a where a.provider_id=p_provider;
end; $$;

create function public.set_commission(p_percent numeric) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if p_percent is null or p_percent not between 0 and 50 then raise exception 'Choose a commission from 0 to 50%%'; end if;
 update public.settings set commission_percent=p_percent where id;
 perform private.audit('commission_changed',null);
end; $$;

-- Same as 017, plus: a confirmed card payment is recorded in the ledger, and a full refund reverses it.
create or replace function private.gateway_event(p_environment text,p_event text,p_tracker text,p_kind text,p_amount integer,p_currency text,p_balance integer)
returns void language plpgsql security definer set search_path='' as $$
declare p public.gateway_payments; new_refunded integer; pay public.payments;
begin
 if p_event is null or p_event !~ '^evt_[a-zA-Z0-9-]{8,100}$' or p_kind not in ('payment.succeeded','payment.failed','payment.refunded','void.succeeded') or p_kind is null then raise exception 'Invalid event'; end if;
 select * into p from public.gateway_payments where tracker=p_tracker and environment=p_environment for update;
 if not found then raise exception 'Unknown payment; retry notification'; end if;
 if exists(select 1 from private.gateway_events where environment=p_environment and event_id=p_event) then return; end if;
 if p_kind='payment.succeeded' then
   if p_amount is distinct from p.amount_minor or p_currency is distinct from p.currency then raise exception 'Payment total mismatch'; end if;
   if p.status in ('Initializing','Pending','Failed') then
     update public.gateway_payments set status='Paid',updated_at=now() where id=p.id;
     select * into pay from public.payments where booking_id=p.booking_id for update;
     if pay.id is null then
       insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
       values(p.booking_id,p.patient_id,p.amount_minor,p.currency,'Card','SFPY-'||p.tracker,'Pending',p_environment) returning * into pay;
     end if;
     if pay.status in ('Pending','Failed') then
       perform private.record_payment(pay.id,'Card',p_environment,p.tracker,null);
     end if;
   end if;
 elsif p_kind='payment.failed' then
   if p.status in ('Initializing','Pending') then update public.gateway_payments set status='Failed',updated_at=now() where id=p.id; end if;
 elsif p_kind='payment.refunded' then
   if p_balance is null or p_balance<0 or p_balance>p.amount_minor or p_currency is distinct from p.currency then raise exception 'Invalid refund balance'; end if;
   new_refunded:=greatest(p.refunded_minor,p.amount_minor-p_balance);
   if new_refunded=0 then raise exception 'Invalid refund balance'; end if;
   update public.gateway_payments set refunded_minor=new_refunded,
     status=case when new_refunded=amount_minor then 'Refunded' else 'Partially refunded' end,updated_at=now() where id=p.id;
   if new_refunded=p.amount_minor then
     select * into pay from public.payments where booking_id=p.booking_id and method='Card' and status='Paid' for update;
     if pay.id is not null then
       update public.payments set status='Refunded',refunded_at=now(),updated_at=now() where id=pay.id;
       insert into public.payment_history(payment_id,status,actor) values(pay.id,'Refunded',pay.patient_id);
       perform private.reverse_earning(pay.id);
     end if;
   end if;
 else
   -- A void requires reconciliation; never invent a refund or keep showing Paid.
   update public.gateway_payments set status='Needs review',updated_at=now() where id=p.id;
 end if;
 insert into private.gateway_events(environment,event_id,payment_id,kind) values(p_environment,p_event,p.id,p_kind);
end; $$;

revoke all on function public.start_payment(uuid,text),public.finish_demo_payment(uuid,boolean),public.record_cash(uuid),
 public.refund_payment(uuid,text),public.payout_balances(),public.record_payout(uuid,text),public.save_payout_account(text,text,text),
 public.my_payout_account(),public.payout_account_for(uuid),public.set_commission(numeric) from public;
grant execute on function public.start_payment(uuid,text),public.finish_demo_payment(uuid,boolean),public.record_cash(uuid),
 public.refund_payment(uuid,text),public.payout_balances(),public.record_payout(uuid,text),public.save_payout_account(text,text,text),
 public.my_payout_account(),public.payout_account_for(uuid),public.set_commission(numeric) to authenticated;

-- Payments already made in the old simulation get receipts and earning entries so the history adds up.
do $$
declare pay record; comm integer;
begin
 for pay in select p.*,b.provider_id as provider,b.commission_percent as pct from public.payments p join public.bookings b on b.id=p.booking_id
  where p.status in ('Paid','Refunded') and p.receipt_number is null order by p.created_at loop
  update public.payments set receipt_number=private.next_receipt(),paid_at=coalesce(paid_at,pay.updated_at) where id=pay.id;
  if pay.provider is not null and not exists(select 1 from public.earnings where payment_id=pay.id) then
   comm:=round(pay.amount_minor*pay.pct/100);
   insert into public.earnings(booking_id,provider_id,payment_id,kind,gross_minor,commission_percent,commission_minor,net_minor,held_by)
   values(pay.booking_id,pay.provider,pay.id,'earning',pay.amount_minor,pay.pct,comm,pay.amount_minor-comm,'careathome');
   if pay.status='Refunded' then perform private.reverse_earning(pay.id); end if;
  end if;
 end loop;
end $$;
