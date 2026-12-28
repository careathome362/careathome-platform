-- Required mobile number (December 28, supervisor-approved). Everyone gives an active mobile number with
-- their email; codes still go by email only (no SMS cost). One number = one account, verified or not.
-- The patient may give a contact number for a visit; the visit's professional sees it to call, and the
-- patient sees the professional's number, from acceptance until a day after the visit.

-- 1. One number, one account. Typed-but-unverified duplicates from the SMS trial keep only the oldest.
update public.identity_users u set "phoneNumber"=null,"phoneVerified"=false
 where u."phoneNumber" is not null and exists(
  select 1 from public.identity_users o where o."phoneNumber"=u."phoneNumber" and o.id<>u.id
   and (o."phoneVerified" > u."phoneVerified" or (o."phoneVerified"=u."phoneVerified" and (o."createdAt",o.id) < (u."createdAt",u.id))));
create unique index identity_users_one_phone on public.identity_users("phoneNumber") where "phoneNumber" is not null;
alter table public.identity_users add column "phoneConsentAt" timestamptz;

create or replace function private.phone_available(p_phone text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.identity_users where "phoneNumber"=p_phone)
  and not exists(select 1 from private.released_phones where phone=p_phone and released_at>now()-interval '30 days');
$$;

-- Saves the account's active number (sign-up, the required screen, Settings). Not SMS-verified.
create function private.set_mobile(p_user uuid,p_phone text,p_consent boolean) returns void
language plpgsql security definer set search_path='' as $$
declare old text;
begin
 if p_phone !~ '^\+923[0-9]{9}$' then raise exception 'Enter a Pakistani mobile number'; end if;
 if not p_consent then raise exception 'Agree to be contacted about your care'; end if;
 select "phoneNumber" into old from public.identity_users where id=p_user for update;
 if not found then raise exception 'Not permitted'; end if;
 if old is not distinct from p_phone then
  update public.identity_users set "phoneConsentAt"=coalesce("phoneConsentAt",now()) where id=p_user;
  return;
 end if;
 if exists(select 1 from public.identity_users where "phoneNumber"=p_phone and id<>p_user)
  or exists(select 1 from private.released_phones where phone=p_phone and user_id<>p_user and released_at>now()-interval '30 days') then
  raise exception 'Phone number already linked to another account';
 end if;
 update public.identity_users set "phoneNumber"=p_phone,"phoneVerified"=false,"phoneConsentAt"=now(),"updatedAt"=now() where id=p_user;
 insert into public.audit_log(actor,action,target) values(p_user,case when old is null then 'mobile_added' else 'mobile_changed' end,p_user);
end; $$;
revoke all on function private.set_mobile(uuid,text,boolean) from public;
grant execute on function private.set_mobile(uuid,text,boolean) to careathome_auth;

-- Whether the signed-in person still has to give a number (administrators don't).
create function public.mobile_needed() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select u."phoneNumber" is null and p.role<>'admin' from public.identity_users u join public.profiles p on p.id=u.id where u.id=auth.uid()),false);
$$;

-- 2. Administrators: every account's number, and freeing a number typed by mistake.
create function public.admin_account_phones() returns table(user_id uuid, phone text)
language sql stable security definer set search_path='' as $$
 select u.id,u."phoneNumber" from public.identity_users u where u."phoneNumber" is not null and private.admin_allowed();
$$;
create function public.admin_free_mobile(p_user uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 update public.identity_users set "phoneNumber"=null,"phoneVerified"=false,"phoneConsentAt"=null,"updatedAt"=now()
  where id=p_user and "phoneNumber" is not null;
 if not found then raise exception 'This account has no mobile number'; end if;
 perform private.audit('mobile_freed',p_user);
end; $$;

-- 3. Visit contact number: optional, set by the patient; empty means the account's number.
alter table public.bookings add column contact_phone text check(contact_phone ~ '^\+923[0-9]{9}$');
create function public.set_visit_contact(p_booking uuid,p_phone text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if p_phone is not null and p_phone !~ '^\+923[0-9]{9}$' then raise exception 'Enter a Pakistani mobile number'; end if;
 update public.bookings set contact_phone=p_phone
  where id=p_booking and patient_id=auth.uid() and status not in ('Completed','Cancelled');
 if not found then raise exception 'Not permitted'; end if;
end; $$;

-- Phone numbers for one visit, for a Call button: the professional sees the patient's (visit contact or
-- account number); the patient sees the professional's; only from acceptance until a day after the visit.
-- Administrators see both at any time.
create function public.visit_phones(p_booking uuid) returns table(patient_phone text, provider_phone text)
language plpgsql stable security definer set search_path='' as $$
declare b public.bookings; open boolean; pat text; pro text;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 select * into b from public.bookings x where x.id=p_booking;
 if not found then raise exception 'Not permitted'; end if;
 open := b.provider_id is not null and b.accepted_at is not null and b.status<>'Cancelled' and now()<b.ends_at+interval '1 day';
 select coalesce(b.contact_phone,u."phoneNumber") into pat from public.identity_users u where u.id=b.patient_id;
 select coalesce(u."phoneNumber",nullif(c.phone,'')) into pro from public.identity_users u
  left join public.provider_contacts c on c.provider_id=u.id where u.id=b.provider_id;
 if private.has_role('admin') then return query select pat,pro;
 elsif b.provider_id=auth.uid() then return query select case when open then pat end, null::text;
 elsif b.patient_id=auth.uid() then return query select b.contact_phone, case when open then pro end;
 else raise exception 'Not permitted';
 end if;
end; $$;

revoke all on function public.mobile_needed(),public.admin_account_phones(),public.admin_free_mobile(uuid),
 public.set_visit_contact(uuid,text),public.visit_phones(uuid) from public;
grant execute on function public.mobile_needed(),public.admin_account_phones(),public.admin_free_mobile(uuid),
 public.set_visit_contact(uuid,text),public.visit_phones(uuid) to authenticated;

-- 4. Changing the number in Settings: password + an email code (purpose "mobile").
create or replace function private.issue_email_challenge(p_id uuid,p_actor uuid,p_email text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_purpose not in ('login','recover','password','email','admin','email-confirm','invite-accept','revoke-link','sessions','mfa-enroll',
  'mfa-disable','mfa-backup','settings','account','close-account','request-policy','account-role','commission','owner-account',
  'phone','sms-settings','sms-sender','mobile')
 or p_context !~ '^[a-f0-9]{64}$' or p_code !~ '^[a-f0-9]{64}$' or p_ip !~ '^[a-f0-9]{64}$' or length(p_email)>254 then return 'invalid'; end if;
 perform pg_advisory_xact_lock(7400182026);
 if exists(select 1 from private.email_challenges where email=p_email and created_at>now()-interval '60 seconds') then return 'cooldown'; end if;
 if (select count(*) from private.email_challenges where email=p_email and created_at>now()-interval '1 hour')>=10
 or (select count(*) from private.email_challenges where ip_hash=p_ip and channel='email' and created_at>now()-interval '1 hour')>=100
 or (p_email not like '%.test' and (select count(*) from private.email_challenges where channel='email' and email not like '%.test' and created_at>now()-interval '24 hours')>=300) then return 'limited'; end if;
 update private.email_challenges set revoked_at=now() where email=p_email and purpose=p_purpose and consumed_at is null and revoked_at is null;
 insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash) values(p_id,p_actor,p_email,p_purpose,p_context,p_code,p_ip);
 return 'created';
end; $$;

-- 5. Download my data: the number, when you agreed to be called, and visit contact numbers.
create or replace function public.my_data_export() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb:=private.my_data_export_v2();
begin
 return jsonb_set(result,'{format}','"CareAtHome personal data export, version 3"')||jsonb_build_object('mobile',
  (select jsonb_build_object('number',u."phoneNumber",'verified',u."phoneVerified",'contact_agreed_at',u."phoneConsentAt")
   from public.identity_users u where u.id=auth.uid()),
  'visit_contact_numbers',coalesce((select jsonb_agg(jsonb_build_object('visit',b.id,'number',b.contact_phone) order by b.starts_at desc)
   from public.bookings b where b.patient_id=auth.uid() and b.contact_phone is not null),'[]'));
end; $$;

-- Erasure also clears the agreement and every visit contact number.
create or replace function public.admin_complete_erasure(p_id uuid) returns text[]
language plpgsql security definer set search_path='' as $$
declare who uuid; paths text[];
begin
 select user_id into who from private.erasure_requests where id=p_id and status='Pending';
 paths:=private.complete_erasure_v2(p_id);  -- checks the administrator, the request and the closed account
 if who is not null then
  update public.identity_users set "phoneNumber"=null,"phoneVerified"=false,"phoneConsentAt"=null where id=who;
  delete from private.released_phones where user_id=who;
  update public.bookings set contact_phone=null where patient_id=who;
 end if;
 return paths;
end; $$;
