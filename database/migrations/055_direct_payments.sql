-- Direct payments and commission dues (owner's decision, Dec 18).
-- No merchant account: after the visit the patient pays the professional directly (Easypaisa, JazzCash,
-- bank transfer or cash). The patient taps "I've paid", the professional taps "Received". The visit's
-- commission (rate in force at booking, on the final agreed price) becomes a due that the professional
-- pays into one of CareAtHome's own accounts, with the transaction ID and a screenshot. An administrator
-- approves or rejects it. At 3 unpaid dues the professional is paused (hidden, no new requests) until paid.

alter table public.settings add column commission_pause_after integer not null default 3 check(commission_pause_after between 1 and 20);

alter table public.payments drop constraint payments_method;
alter table public.payments add constraint payments_method
 check(method in ('Local simulation','Cash','Card','JazzCash','Easypaisa','Raast','Bank transfer'));
alter table public.payments
 add column patient_paid_at timestamptz,
 add column patient_method text check(patient_method is null or patient_method in ('Easypaisa','JazzCash','Bank transfer','Cash')),
 add column patient_reference text check(patient_reference is null or length(patient_reference) between 3 and 60);

-- CareAtHome's own accounts, where professionals send the commission.
create table private.owner_accounts (
 id uuid primary key default gen_random_uuid(),
 kind text not null check(kind in ('Easypaisa','JazzCash','Bank account')),
 account_title text not null check(length(account_title) between 2 and 100),
 account_number text not null check(length(account_number) between 6 and 34),
 bank_name text check(bank_name is null or length(bank_name) between 2 and 80),
 iban text check(iban is null or iban ~ '^PK[0-9]{2}[A-Z]{4}[0-9A-Z]{16}$'),
 active boolean not null default true,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 updated_by uuid references public.profiles(id)
);
alter table private.owner_accounts enable row level security;
revoke all on private.owner_accounts from public;

-- A professional's commission payment: which dues it covers, where it went, its proof and the decision.
create table private.commission_payments (
 id uuid primary key default gen_random_uuid(),
 provider_id uuid not null references public.provider_profiles(id),
 amount_minor integer not null check(amount_minor>=0),
 method text not null check(method in ('Easypaisa','JazzCash','Bank transfer','Waived')),
 owner_account_id uuid references private.owner_accounts(id),
 reference text not null check(length(reference) between 3 and 60),
 status text not null default 'Pending' check(status in ('Pending','Approved','Rejected')),
 note text check(note is null or length(note) between 3 and 300),
 created_at timestamptz not null default now(),
 decided_by uuid references public.profiles(id),
 decided_at timestamptz
);
-- The same transaction ID cannot be used twice (unless the earlier one was rejected).
create unique index commission_payments_reference on private.commission_payments(upper(reference))
 where status<>'Rejected' and method<>'Waived';
create index commission_payments_waiting on private.commission_payments(created_at) where status='Pending';
alter table private.commission_payments enable row level security;
revoke all on private.commission_payments from public;

-- The screenshot, re-encoded by the server (WebP, at most 1600 px) before it is stored.
create table private.commission_proofs (
 payment_id uuid primary key references private.commission_payments(id) on delete cascade,
 image bytea not null check(octet_length(image) between 100 and 600000)
);
alter table private.commission_proofs enable row level security;
revoke all on private.commission_proofs from public;

alter table public.earnings add column commission_payment_id uuid references private.commission_payments(id);

-- A due: the commission on a payment the professional received directly, not yet covered by an approved
-- or waiting commission payment, nor netted in an older payout, nor reversed by a refund.
create function private.open_dues(p_provider uuid)
returns table(earning_id uuid,booking_id uuid,commission_minor integer,created_at timestamptz,waiting boolean)
language sql stable security definer set search_path='' as $$
 select e.id,e.booking_id,e.commission_minor,e.created_at,coalesce(c.status='Pending',false)
 from public.earnings e left join private.commission_payments c on c.id=e.commission_payment_id
 where e.provider_id=p_provider and e.kind='earning' and e.held_by='professional' and e.commission_minor>0
  and e.payout_id is null and (c.id is null or c.status='Pending')
  and not exists(select 1 from public.earnings r where r.payment_id=e.payment_id and r.kind='reversal');
$$;
create function private.unpaid_dues(p_provider uuid) returns integer
language sql stable security definer set search_path='' as $$
 select count(*)::integer from private.open_dues(p_provider) d where not d.waiting;
$$;
create function private.commission_paused(p_provider uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select private.unpaid_dues(p_provider)>=(select commission_pause_after from public.settings where id);
$$;
revoke all on function private.open_dues(uuid),private.unpaid_dues(uuid),private.commission_paused(uuid) from public;

-- A commission pause counts as a pause everywhere (open-request offers, strikes).
create or replace function private.is_paused(p_provider uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.provider_pauses p where p.provider_id=p_provider and p.paused_until>now() and p.lifted_at is null)
  or private.commission_paused(p_provider);
$$;

-- …and no new bookings, invitations or acceptances while paused (visits already confirmed go ahead).
create or replace function private.eligible(p_provider uuid,p_service uuid,p_area text,p_start timestamptz,p_end timestamptz,p_busy timestamptz,p_except uuid default null) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.provider_profiles p join public.services s on s.id=p_service
 where p.id=p_provider and p.verification='Verified' and private.account_active(p.id) and s.active and p.profession=s.category
 and not private.commission_paused(p.id)
 and exists(select 1 from unnest(p.areas) a where lower(trim(a))=lower(trim(p_area)))
 and exists(select 1 from public.provider_services ps where ps.provider_id=p.id and ps.service_id=s.id)
 and (not (select enforce_credential_expiry from public.settings where id) or private.documents_complete(p.id,(p_end at time zone (select timezone from public.settings where id))::date))
 and exists(select 1 from public.availability a where a.provider_id=p.id and a.starts_at<=p_start and a.ends_at>=p_end)
 and not exists(select 1 from public.time_off t where t.provider_id=p.id and tstzrange(t.starts_at,t.ends_at,'[)')&&tstzrange(p_start,p_busy,'[)'))
 and not exists(select 1 from public.bookings b where b.provider_id=p.id and b.id is distinct from p_except and b.status in ('Confirmed','In Progress') and tstzrange(b.starts_at,b.busy_until,'[)')&&tstzrange(p_start,p_busy,'[)')));
$$;

-- The one place a payment becomes Paid (same as 028): money received directly ("offline") is held by the
-- professional, so its commission becomes a due.
create or replace function private.record_payment(p_payment uuid,p_method text,p_environment text,p_reference text,p_actor uuid)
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
  receipt_number=receipt,collected_by=case when p_environment='offline' then p_actor end,updated_at=now() where id=pay.id;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Paid',coalesce(p_actor,b.patient_id));
 if b.provider_id is not null then
  comm:=round(pay.amount_minor*b.commission_percent/100);
  insert into public.earnings(booking_id,provider_id,payment_id,kind,gross_minor,commission_percent,commission_minor,net_minor,held_by)
  values(b.id,b.provider_id,pay.id,'earning',pay.amount_minor,b.commission_percent,comm,pay.amount_minor-comm,
   case when p_environment='offline' then 'professional' else 'careathome' end);
  if p_environment<>'offline' then
   perform private.notify(b.provider_id,b.id,'Payment recorded for your visit: '||private.rupees(pay.amount_minor),'payment:'||pay.id||':earning');
  end if;
 end if;
 perform private.notify(b.patient_id,b.id,'Payment received · receipt '||receipt,'payment:'||pay.id||':paid');
 perform private.audit('payment_recorded',pay.id);
end; $$;

-- Reminders as dues build up: the first due, a warning at one before the limit, and the pause itself.
create function private.commission_due_notice() returns trigger
language plpgsql security definer set search_path='' as $$
declare n integer; lim integer:=(select commission_pause_after from public.settings where id); total bigint;
begin
 if new.kind<>'earning' or new.held_by<>'professional' or new.commission_minor<=0 then return new; end if;
 n:=private.unpaid_dues(new.provider_id);
 select coalesce(sum(d.commission_minor),0) into total from private.open_dues(new.provider_id) d where not d.waiting;
 perform private.notify(new.provider_id,new.booking_id,
  case when n>=lim then 'Your account is paused: pay '||private.rupees(total::integer)||' commission to receive requests again'
   when n=lim-1 then 'Commission due: '||private.rupees(total::integer)||' for '||n||' visits. One more unpaid visit pauses your account'
   else 'Commission due for this visit: '||private.rupees(new.commission_minor) end,
  'commission:'||new.id);
 return new;
end; $$;
revoke all on function private.commission_due_notice() from public;
create trigger earnings_commission_due after insert on public.earnings
 for each row execute function private.commission_due_notice();

-- Patient: "I've paid" (after the visit has started), with how and an optional reference.
create function public.mark_paid(p_booking uuid,p_method text,p_reference text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; ref text:='DIRECT-'||gen_random_uuid();
 r text:=nullif(trim(coalesce(p_reference,'')),'');
begin
 if not private.has_role('patient') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.patient_id<>auth.uid() or b.accepted_at is null then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'You can pay once the visit has started'; end if;
 if p_method is null or p_method not in ('Easypaisa','JazzCash','Bank transfer','Cash') then raise exception 'Choose how you paid'; end if;
 if r is not null and length(r) not between 3 and 60 then raise exception 'Check the transaction ID'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment,patient_paid_at,patient_method,patient_reference)
  values(b.id,b.patient_id,b.price_minor,b.currency,p_method,ref,'Pending','offline',now(),p_method,r) returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,currency=b.currency,method=p_method,environment='offline',status='Pending',
   patient_paid_at=now(),patient_method=p_method,patient_reference=r,updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 insert into public.payment_history(payment_id,status,actor) values(pay.id,'Patient paid',auth.uid());
 perform private.notify(b.provider_id,b.id,
  (select split_part(name,' ',1) from public.profiles where id=b.patient_id)||' says they paid '||private.rupees(b.price_minor)||' by '||p_method||'. Confirm when you receive it',
  'payment:'||pay.id||':patient-paid');
 perform private.audit('payment_marked_paid',pay.id);
end; $$;

-- Professional: "Received". Records the payment (receipt for the patient) and creates the commission due.
create function public.confirm_received(p_booking uuid,p_method text default null) returns void
language plpgsql security definer set search_path='' as $$
declare b public.bookings; pay public.payments; m text; ref text:='DIRECT-'||gen_random_uuid();
begin
 if not private.has_role('provider') or not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings where id=p_booking for update;
 if not found or b.provider_id<>auth.uid() or b.accepted_at is null then raise exception 'Not permitted'; end if;
 if b.status not in ('In Progress','Completed') then raise exception 'You can confirm payment once the visit has started'; end if;
 select * into pay from public.payments where id=private.current_payment(b.id) for update;
 if private.paid_elsewhere(b.id) or pay.status in ('Paid','Refunded') then raise exception 'This visit is already paid'; end if;
 m:=coalesce(nullif(p_method,''),pay.patient_method,'Cash');
 if m not in ('Easypaisa','JazzCash','Bank transfer','Cash') then raise exception 'Choose how you were paid'; end if;
 if pay.id is null then
  insert into public.payments(booking_id,patient_id,amount_minor,currency,method,reference,status,environment)
  values(b.id,b.patient_id,b.price_minor,b.currency,m,ref,'Pending','offline') returning * into pay;
 else
  update public.payments set amount_minor=b.price_minor,currency=b.currency,method=m,environment='offline',updated_at=now()
  where id=pay.id returning * into pay;
 end if;
 perform private.record_payment(pay.id,m,'offline',coalesce(pay.patient_reference,pay.reference),auth.uid());
end; $$;

-- Patient: where to send the money (the professional's own account), once the visit has started.
create function public.pay_details(p_booking uuid)
returns table(method text,account_title text,account_number text,amount_minor integer,currency text,professional text)
language plpgsql security definer set search_path='' as $$
declare b public.bookings;
begin
 select * into b from public.bookings where id=p_booking;
 if not found or b.patient_id<>auth.uid() or b.accepted_at is null or not private.active_user()
  or b.status not in ('In Progress','Completed') then raise exception 'Not permitted'; end if;
 return query select a.method,a.account_title,a.account_number,b.price_minor,b.currency,pp.public_name
 from public.provider_profiles pp left join public.payout_accounts a on a.provider_id=pp.id where pp.id=b.provider_id;
end; $$;

-- CareAtHome's accounts: professionals see the active ones, administrators see all.
create function public.owner_accounts()
returns table(id uuid,kind text,account_title text,account_number text,bank_name text,iban text,active boolean,updated_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not (private.has_role('provider') or private.has_role('admin')) then raise exception 'Not permitted'; end if;
 return query select o.id,o.kind,o.account_title,o.account_number,o.bank_name,o.iban,o.active,o.updated_at
 from private.owner_accounts o where o.active or private.has_role('admin')
 order by o.active desc,o.kind,o.created_at;
end; $$;

create function public.save_owner_account(p_id uuid,p_kind text,p_title text,p_number text,p_bank text,p_iban text,p_active boolean)
returns uuid language plpgsql security definer set search_path='' as $$
declare n text:=regexp_replace(coalesce(p_number,''),'[\s-]','','g'); i text:=nullif(upper(regexp_replace(coalesce(p_iban,''),'[\s-]','','g')),'');
 bank text:=nullif(trim(coalesce(p_bank,'')),''); result uuid; p record;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if p_kind is null or p_kind not in ('Easypaisa','JazzCash','Bank account') then raise exception 'Choose the account type'; end if;
 if length(trim(coalesce(p_title,''))) not between 2 and 100 then raise exception 'Enter the account title'; end if;
 if p_kind in ('Easypaisa','JazzCash') and n !~ '^03[0-9]{9}$' then raise exception 'Enter the mobile account number as 03XXXXXXXXX'; end if;
 if p_kind='Bank account' and (bank is null or i is null or i !~ '^PK[0-9]{2}[A-Z]{4}[0-9A-Z]{16}$' or n !~ '^[0-9]{6,20}$') then
  raise exception 'Enter the bank name, account number and a 24-character IBAN starting with PK';
 end if;
 if p_kind<>'Bank account' then i:=null; bank:=null; end if;
 if p_id is null then
  insert into private.owner_accounts(kind,account_title,account_number,bank_name,iban,active,updated_by)
  values(p_kind,trim(p_title),n,bank,i,coalesce(p_active,true),auth.uid()) returning id into result;
 else
  update private.owner_accounts set kind=p_kind,account_title=trim(p_title),account_number=n,bank_name=bank,iban=i,
   active=coalesce(p_active,true),updated_at=now(),updated_by=auth.uid() where id=p_id returning id into result;
  if result is null then raise exception 'Not permitted'; end if;
 end if;
 -- Professionals hear about every change, so a faked account change cannot go unnoticed.
 for p in select pp.id from public.provider_profiles pp where pp.verification='Verified' and private.account_active(pp.id) loop
  perform private.notify(p.id,null,'CareAtHome''s payment accounts were updated. Check them before paying commission',
   'owner-accounts:'||result||':'||extract(epoch from now())::bigint);
 end loop;
 perform private.audit('owner_account_saved',result);
 return result;
end; $$;

-- Professional: what is owed, visit by visit.
create function public.commission_dues()
returns table(earning_id uuid,booking_id uuid,visit_at timestamptz,service text,patient text,gross_minor integer,
 commission_percent numeric,commission_minor integer,waiting boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('provider') then raise exception 'Not permitted'; end if;
 return query select d.earning_id,d.booking_id,b.starts_at,s.name,split_part(pr.name,' ',1),e.gross_minor,e.commission_percent,
  d.commission_minor,d.waiting
 from private.open_dues(auth.uid()) d join public.earnings e on e.id=d.earning_id join public.bookings b on b.id=d.booking_id
 join public.services s on s.id=b.service_id join public.profiles pr on pr.id=b.patient_id
 order by d.waiting,b.starts_at;
end; $$;

create function public.commission_standing()
returns table(unpaid_count integer,unpaid_minor bigint,waiting_minor bigint,pause_after integer,paused boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('provider') then raise exception 'Not permitted'; end if;
 return query select (count(*) filter (where not d.waiting))::integer,
  coalesce(sum(d.commission_minor) filter (where not d.waiting),0)::bigint,
  coalesce(sum(d.commission_minor) filter (where d.waiting),0)::bigint,
  (select commission_pause_after from public.settings where id),
  private.commission_paused(auth.uid())
 from private.open_dues(auth.uid()) d;
end; $$;

-- Professional: "I've paid the commission", for the chosen dues. The screenshot is stored by the server.
create function public.submit_commission(p_earnings uuid[],p_account uuid,p_reference text) returns uuid
language plpgsql security definer set search_path='' as $$
declare acct private.owner_accounts; total bigint; n integer; result uuid; was boolean:=private.commission_paused(auth.uid()); r text:=trim(coalesce(p_reference,''));
begin
 if not private.active_user() or not private.has_role('provider') then raise exception 'Not permitted'; end if;
 if p_earnings is null or cardinality(p_earnings)=0 or cardinality(p_earnings)>100 then raise exception 'Choose the visits you are paying for'; end if;
 select * into acct from private.owner_accounts where id=p_account and active;
 if not found then raise exception 'Choose the CareAtHome account you paid into'; end if;
 if length(r) not between 3 and 60 or r !~ '^[A-Za-z0-9 ._/-]+$' then raise exception 'Enter the transaction ID from your payment'; end if;
 if exists(select 1 from private.commission_payments where upper(reference)=upper(r) and status<>'Rejected' and method<>'Waived') then
  raise exception 'This transaction ID was already used';
 end if;
 perform 1 from public.earnings where id=any(p_earnings) for update;
 select count(*),coalesce(sum(d.commission_minor),0) into n,total
 from private.open_dues(auth.uid()) d where d.earning_id=any(p_earnings) and not d.waiting;
 if n<>cardinality(p_earnings) then raise exception 'Some of these visits are not waiting for payment'; end if;
 insert into private.commission_payments(provider_id,amount_minor,method,owner_account_id,reference)
 values(auth.uid(),total,case acct.kind when 'Bank account' then 'Bank transfer' else acct.kind end,acct.id,r) returning id into result;
 update public.earnings set commission_payment_id=result where id=any(p_earnings);
 perform private.notify_admins(null,'Commission payment to check: '||private.rupees(total::integer)||' from '||
  (select public_name from public.provider_profiles where id=auth.uid()),'commission-payment:'||result);
 -- A payment waiting for the check does not count as unpaid, so a pause lifts at once (a rejection brings it back).
 if was and not private.commission_paused(auth.uid()) then
  perform private.notify(auth.uid(),null,'Your account is active again. You can receive new requests','commission-active:'||result);
 end if;
 perform private.audit('commission_submitted',result);
 return result;
end; $$;

-- The server stores the re-encoded screenshot right after submit_commission (only for a waiting payment of yours).
create function public.attach_commission_proof(p_payment uuid,p_image text) returns void
language plpgsql security definer set search_path='' as $$
declare bytes bytea;
begin
 if not private.active_user() or not exists(select 1 from private.commission_payments
  where id=p_payment and provider_id=auth.uid() and status='Pending') then raise exception 'Not permitted'; end if;
 bytes:=decode(coalesce(p_image,''),'base64');
 if octet_length(bytes) not between 100 and 600000 then raise exception 'Upload a screenshot under 5 MB'; end if;
 insert into private.commission_proofs(payment_id,image) values(p_payment,bytes)
 on conflict(payment_id) do update set image=excluded.image;
end; $$;

-- The screenshot: for the professional who sent it and administrators.
create function public.commission_proof(p_payment uuid) returns text
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not exists(select 1 from private.commission_payments c where c.id=p_payment
  and (c.provider_id=auth.uid() or private.has_role('admin'))) then return null; end if;
 return (select translate(encode(f.image,'base64'),E'\n','') from private.commission_proofs f where f.payment_id=p_payment);
end; $$;

-- History of commission payments: the professional's own, or all for administrators (optionally by status).
create function public.commission_payments(p_status text default null)
returns table(id uuid,provider_id uuid,professional text,amount_minor integer,method text,account text,reference text,
 status text,note text,created_at timestamptz,decided_at timestamptz,visits integer,has_proof boolean)
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=private.has_role('admin');
begin
 if not private.active_user() or not (admin or private.has_role('provider')) then raise exception 'Not permitted'; end if;
 return query select c.id,c.provider_id,pp.public_name,c.amount_minor,c.method,
  coalesce(o.kind||' · '||o.account_title||' · '||right(o.account_number,4),'—'),c.reference,c.status,c.note,c.created_at,c.decided_at,
  (select count(*)::integer from public.earnings e where e.commission_payment_id=c.id),
  exists(select 1 from private.commission_proofs f where f.payment_id=c.id)
 from private.commission_payments c join public.provider_profiles pp on pp.id=c.provider_id
 left join private.owner_accounts o on o.id=c.owner_account_id
 where (admin or c.provider_id=auth.uid()) and (p_status is null or c.status=p_status)
 order by c.status='Pending' desc,c.created_at desc limit 200;
end; $$;

-- Administrator: approve (the dues are settled) or reject with a reason (the dues are open again).
create function public.decide_commission(p_payment uuid,p_approve boolean,p_note text default null) returns void
language plpgsql security definer set search_path='' as $$
declare c private.commission_payments; was boolean; v_note text:=nullif(trim(coalesce(p_note,'')),'');
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select * into c from private.commission_payments where id=p_payment for update;
 if not found or c.status<>'Pending' then raise exception 'This payment is not waiting for a check'; end if;
 if not coalesce(p_approve,false) and (v_note is null or length(v_note) not between 3 and 300) then
  raise exception 'Give the reason in 3 to 300 characters';
 end if;
 was:=private.commission_paused(c.provider_id);
 update private.commission_payments set status=case when p_approve then 'Approved' else 'Rejected' end,note=v_note,
  decided_by=auth.uid(),decided_at=now() where id=c.id;
 if p_approve then
  perform private.notify(c.provider_id,null,'Commission payment approved: '||private.rupees(c.amount_minor)||' · thank you','commission-payment:'||c.id||':approved');
 else
  update public.earnings set commission_payment_id=null where commission_payment_id=c.id;
  perform private.notify(c.provider_id,null,'Commission payment not accepted: '||v_note,'commission-payment:'||c.id||':rejected');
  if private.commission_paused(c.provider_id) then
   perform private.notify(c.provider_id,null,'Your account is paused again: pay the commission to receive requests','commission-paused:'||c.id);
  end if;
 end if;
 if was and not private.commission_paused(c.provider_id) then
  perform private.notify(c.provider_id,null,'Your account is active again. You can receive new requests','commission-active:'||c.id);
 end if;
 perform private.audit(case when p_approve then 'commission_approved' else 'commission_rejected' end,c.id);
end; $$;

-- Administrator: waive a visit's commission, with a reason (recorded as an approved, zero-cost settlement).
create function public.waive_commission(p_earning uuid,p_reason text) returns void
language plpgsql security definer set search_path='' as $$
declare d record; result uuid; was boolean; v_reason text:=trim(coalesce(p_reason,''));
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(v_reason) not between 3 and 300 then raise exception 'Give the reason in 3 to 300 characters'; end if;
 select e.id,e.provider_id,e.commission_minor into d from public.earnings e where e.id=p_earning for update;
 if not found or not exists(select 1 from private.open_dues(d.provider_id) x where x.earning_id=d.id and not x.waiting) then
  raise exception 'This commission is not waiting for payment';
 end if;
 was:=private.commission_paused(d.provider_id);
 insert into private.commission_payments(provider_id,amount_minor,method,reference,status,note,decided_by,decided_at)
 values(d.provider_id,0,'Waived','WAIVED-'||left(gen_random_uuid()::text,8),'Approved',v_reason,auth.uid(),now()) returning id into result;
 update public.earnings set commission_payment_id=result where id=d.id;
 perform private.notify(d.provider_id,null,'A commission of '||private.rupees(d.commission_minor)||' was waived: '||v_reason,'commission-waived:'||result);
 if was and not private.commission_paused(d.provider_id) then
  perform private.notify(d.provider_id,null,'Your account is active again. You can receive new requests','commission-active:'||result);
 end if;
 perform private.audit('commission_waived',result);
end; $$;

-- Administrator: the collections board.
create function public.commission_board()
returns table(provider_id uuid,professional text,unpaid_count integer,unpaid_minor bigint,waiting_minor bigint,
 oldest_due timestamptz,paused boolean)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 return query select pp.id,pp.public_name,
  (count(*) filter (where not d.waiting))::integer,
  coalesce(sum(d.commission_minor) filter (where not d.waiting),0)::bigint,
  coalesce(sum(d.commission_minor) filter (where d.waiting),0)::bigint,
  min(d.created_at) filter (where not d.waiting),
  private.commission_paused(pp.id)
 from public.provider_profiles pp cross join lateral private.open_dues(pp.id) d
 group by pp.id,pp.public_name
 order by 7 desc,4 desc;
end; $$;

-- Administrator: visits the patient says are paid but the professional has not confirmed.
create function public.unconfirmed_payments()
returns table(booking_id uuid,patient text,professional text,amount_minor integer,method text,reference text,patient_paid_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 return query select p.booking_id,pr.name,pp.public_name,p.amount_minor,p.patient_method,p.patient_reference,p.patient_paid_at
 from public.payments p join public.bookings b on b.id=p.booking_id join public.profiles pr on pr.id=p.patient_id
 left join public.provider_profiles pp on pp.id=b.provider_id
 where p.status='Pending' and p.patient_paid_at is not null order by p.patient_paid_at limit 200;
end; $$;

-- Payouts (028) settle only what CareAtHome holds; commission on money received directly is settled above.
create or replace function public.payout_balances()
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
 from public.provider_profiles p join public.earnings e on e.provider_id=p.id and e.payout_id is null and e.commission_payment_id is null
 group by p.id,p.public_name
 order by 3 desc;
end; $$;

create or replace function public.record_payout(p_provider uuid,p_reference text) returns uuid language plpgsql security definer set search_path='' as $$
declare acct public.payout_accounts; owed bigint; out_id uuid;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_reference,''))) not between 3 and 100 then raise exception 'Enter the payout reference'; end if;
 select * into acct from public.payout_accounts where provider_id=p_provider;
 if not found then raise exception 'The professional has not added a payout account'; end if;
 perform 1 from public.earnings where provider_id=p_provider and payout_id is null and commission_payment_id is null for update;
 select coalesce(sum(case when held_by='careathome' then net_minor else -commission_minor end),0) into owed
 from public.earnings where provider_id=p_provider and payout_id is null and commission_payment_id is null;
 if owed<=0 then raise exception 'Nothing is owed to this professional'; end if;
 insert into public.payouts(provider_id,amount_minor,method,reference,account_title,account_last4,created_by)
 values(p_provider,owed,acct.method,trim(p_reference),acct.account_title,right(acct.account_number,4),auth.uid()) returning id into out_id;
 update public.earnings set payout_id=out_id where provider_id=p_provider and payout_id is null and commission_payment_id is null;
 perform private.notify(p_provider,null,'Payout sent: '||private.rupees(owed::integer)||' · reference '||trim(p_reference),'payout:'||out_id);
 perform private.audit('payout_recorded',out_id);
 return out_id;
end; $$;

create function public.set_commission_pause(p_after integer) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if p_after is null or p_after not between 1 and 20 then raise exception 'Choose from 1 to 20 unpaid visits'; end if;
 update public.settings set commission_pause_after=p_after where id;
 perform private.audit('commission_pause_changed',auth.uid());
end; $$;

revoke all on function public.mark_paid(uuid,text,text),public.confirm_received(uuid,text),public.pay_details(uuid),
 public.owner_accounts(),public.save_owner_account(uuid,text,text,text,text,text,boolean),public.commission_dues(),
 public.commission_standing(),public.submit_commission(uuid[],uuid,text),public.attach_commission_proof(uuid,text),
 public.commission_proof(uuid),public.commission_payments(text),public.decide_commission(uuid,boolean,text),
 public.waive_commission(uuid,text),public.commission_board(),public.unconfirmed_payments(),public.set_commission_pause(integer) from public;
grant execute on function public.mark_paid(uuid,text,text),public.confirm_received(uuid,text),public.pay_details(uuid),
 public.owner_accounts(),public.save_owner_account(uuid,text,text,text,text,text,boolean),public.commission_dues(),
 public.commission_standing(),public.submit_commission(uuid[],uuid,text),public.attach_commission_proof(uuid,text),
 public.commission_proof(uuid),public.commission_payments(text),public.decide_commission(uuid,boolean,text),
 public.waive_commission(uuid,text),public.commission_board(),public.unconfirmed_payments(),public.set_commission_pause(integer) to authenticated;

-- Changing where professionals send money needs the administrator's password and an email code.
create or replace function private.issue_email_challenge(p_id uuid,p_actor uuid,p_email text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_purpose not in ('login','recover','password','email','admin','email-confirm','invite-accept','revoke-link','sessions','mfa-enroll',
  'mfa-disable','mfa-backup','settings','account','close-account','request-policy','account-role','commission','owner-account')
 or p_context !~ '^[a-f0-9]{64}$' or p_code !~ '^[a-f0-9]{64}$' or p_ip !~ '^[a-f0-9]{64}$' or length(p_email)>254 then return 'invalid'; end if;
 perform pg_advisory_xact_lock(7400182026);
 if exists(select 1 from private.email_challenges where email=p_email and created_at>now()-interval '60 seconds') then return 'cooldown'; end if;
 if (select count(*) from private.email_challenges where email=p_email and created_at>now()-interval '1 hour')>=10
 or (select count(*) from private.email_challenges where ip_hash=p_ip and created_at>now()-interval '1 hour')>=100
 or (p_email not like '%.test' and (select count(*) from private.email_challenges where email not like '%.test' and created_at>now()-interval '24 hours')>=300) then return 'limited'; end if;
 update private.email_challenges set revoked_at=now() where email=p_email and purpose=p_purpose and consumed_at is null and revoked_at is null;
 insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash) values(p_id,p_actor,p_email,p_purpose,p_context,p_code,p_ip);
 return 'created';
end; $$;
