-- Sign-in with a mobile number and SMS codes.
-- * Every account keeps one email or mobile number that no other account can use: a verified mobile number
--   belongs to exactly one account, and emails are unique without regard to letter case.
-- * Codes can go by SMS as well as by email. SMS codes use the same table, hashing and five-try rule as
--   email codes, with stricter limits because every SMS costs money.
-- * Administrators manage the phones that send SMS (senders), switch between them and pause SMS.

-- 1. The mobile number on the account. Only Pakistani mobile numbers, stored as +923XXXXXXXXX.
alter table public.identity_users
 add column "phoneNumber" text check ("phoneNumber" ~ '^\+923[0-9]{9}$'),
 add column "phoneVerified" boolean not null default false;
-- A number counts once it is verified: typing someone else's number in never blocks them.
create unique index identity_users_verified_phone on public.identity_users("phoneNumber") where "phoneVerified";
create index identity_users_phone on public.identity_users("phoneNumber") where "phoneNumber" is not null;

-- Emails: Ali@Example.com and ali@example.com are the same account.
do $$
begin
 if exists(select 1 from public.identity_users group by lower(email) having count(*)>1) then
  raise notice 'Two accounts share an email in different letter case; resolve them, then create identity_users_email_lower';
 else
  create unique index identity_users_email_lower on public.identity_users(lower(email));
 end if;
end $$;

-- A changed number stays reserved for its old account for 30 days, so a stolen account can be won back.
create table private.released_phones (
 phone text not null, user_id uuid not null references public.identity_users(id) on delete cascade,
 released_at timestamptz not null default now(), primary key(phone,user_id)
);
alter table private.released_phones enable row level security;
revoke all on private.released_phones from public,anon,authenticated,careathome_app;
grant select,insert,update,delete on private.released_phones to careathome_auth;
create policy authentication_released_phones on private.released_phones to careathome_auth using(true) with check(true);

-- 2. SMS codes share the code table: email holds the destination (an address or a +92 number).
alter table private.email_challenges add column channel text not null default 'email' check(channel in ('email','sms'));
create index email_challenge_sms on private.email_challenges(created_at desc) where channel='sms';

-- 3. SMS settings (one row) and the phones that send SMS.
create table private.sms_settings (
 id boolean primary key default true check(id),
 enabled boolean not null default true,
 daily_cap integer not null default 300 check(daily_cap between 1 and 10000),
 paused_at timestamptz, paused_reason text check(length(paused_reason)<=200),
 consecutive_failures integer not null default 0,
 updated_at timestamptz not null default now(), updated_by uuid references public.identity_users(id) on delete set null
);
insert into private.sms_settings default values;
create table private.sms_senders (
 id uuid primary key default gen_random_uuid(),
 label text not null check(length(trim(label)) between 2 and 60),
 provider text not null default 'textbee' check(provider in ('textbee')),
 device_id text check(device_id ~ '^[A-Za-z0-9_-]{1,100}$'),
 sim_slot smallint check(sim_slot between 0 and 3),
 api_key_encrypted text not null check(length(api_key_encrypted) between 20 and 2000),
 role text not null default 'off' check(role in ('active','backup','off')),
 last_ok_at timestamptz, last_error_at timestamptz, last_error text check(length(last_error)<=200),
 sent_count integer not null default 0, failed_count integer not null default 0,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
-- At most one active and one backup sender.
create unique index sms_one_role on private.sms_senders(role) where role in ('active','backup');
create table private.sms_attempts (
 id bigint generated always as identity primary key,
 sender_id uuid references private.sms_senders(id) on delete set null,
 ok boolean not null, created_at timestamptz not null default now()
);
create index sms_attempts_recent on private.sms_attempts(created_at desc);
alter table private.sms_settings enable row level security;
alter table private.sms_senders enable row level security;
alter table private.sms_attempts enable row level security;
revoke all on private.sms_settings,private.sms_senders,private.sms_attempts from public,anon,authenticated,careathome_app;
grant select on private.sms_settings,private.sms_senders,private.sms_attempts to careathome_auth;
create policy authentication_sms_settings on private.sms_settings for select to careathome_auth using(true);
create policy authentication_sms_senders on private.sms_senders for select to careathome_auth using(true);
create policy authentication_sms_attempts on private.sms_attempts for select to careathome_auth using(true);

-- Test numbers 0300 0000000 to 0300 0000999 never reach a phone: their codes go to the private test inbox,
-- like the .test email addresses, and they skip the limits so automated tests can repeat.
create function private.test_phone(p_phone text) returns boolean language sql immutable set search_path='' as $$
 select p_phone ~ '^\+923000000[0-9]{3}$';
$$;

-- 4. Email codes: the daily email budget counts emails only, and three new purposes.
create or replace function private.issue_email_challenge(p_id uuid,p_actor uuid,p_email text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_purpose not in ('login','recover','password','email','admin','email-confirm','invite-accept','revoke-link','sessions','mfa-enroll',
  'mfa-disable','mfa-backup','settings','account','close-account','request-policy','account-role','commission','owner-account',
  'phone','sms-settings','sms-sender')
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

-- 5. SMS codes. Administrator actions never accept an SMS code (a stolen SIM must not unlock them).
-- Answers: created, cooldown (60 s), limited (number or network), capped (daily budget), paused, invalid.
create function private.issue_sms_challenge(p_id uuid,p_actor uuid,p_phone text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
declare s private.sms_settings; test boolean:=private.test_phone(p_phone);
begin
 if p_purpose not in ('login','recover','password','email','email-confirm','sessions','mfa-enroll','mfa-disable','mfa-backup','close-account','phone','revoke-link')
 or p_phone !~ '^\+923[0-9]{9}$' or p_context !~ '^[a-f0-9]{64}$' or p_code !~ '^[a-f0-9]{64}$' or p_ip !~ '^[a-f0-9]{64}$' then return 'invalid'; end if;
 perform pg_advisory_xact_lock(7400182027);
 select * into s from private.sms_settings;
 if not s.enabled or s.paused_at is not null then return 'paused'; end if;
 if exists(select 1 from private.email_challenges where email=p_phone and created_at>now()-interval '60 seconds') then return 'cooldown'; end if;
 if not test then
  if (select count(*) from private.email_challenges where email=p_phone and created_at>now()-interval '1 hour')>=3
  or (select count(*) from private.email_challenges where email=p_phone and created_at>now()-interval '24 hours')>=5
  or (select count(*) from private.email_challenges where ip_hash=p_ip and channel='sms' and not private.test_phone(email) and created_at>now()-interval '1 hour')>=10
  then return 'limited'; end if;
  if (select count(*) from private.email_challenges where channel='sms' and not private.test_phone(email) and created_at>now()-interval '24 hours')>=s.daily_cap
  then return 'capped'; end if;
 end if;
 update private.email_challenges set revoked_at=now() where email=p_phone and purpose=p_purpose and consumed_at is null and revoked_at is null;
 insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash,channel)
  values(p_id,p_actor,p_phone,p_purpose,p_context,p_code,p_ip,'sms');
 return 'created';
end; $$;

-- Whether to ask for the bot check before the next SMS: many recent SMS from this network or overall.
create function private.sms_needs_check(p_ip text) returns boolean language sql stable security definer set search_path='' as $$
 select (select count(*) from private.email_challenges where ip_hash=p_ip and channel='sms' and not private.test_phone(email) and created_at>now()-interval '1 hour')>=3
  or (select count(*) from private.email_challenges where channel='sms' and not private.test_phone(email) and created_at>now()-interval '24 hours')
     >= (select daily_cap/2 from private.sms_settings);
$$;

-- The audit entry says which way the code came.
create or replace function private.consume_email_challenge(p_id uuid,p_email text,p_purpose text,p_context text,p_code text)
returns boolean language plpgsql security definer set search_path='' as $$
declare c private.email_challenges;
begin
 select * into c from private.email_challenges where id=p_id for update;
 if c.id is null or c.expires_at<=now() or c.delivered_at is null or c.consumed_at is not null or c.revoked_at is not null or c.attempts>=5 then return false; end if;
 update private.email_challenges set attempts=attempts+1 where id=p_id;
 if c.email<>p_email or c.purpose<>p_purpose or c.context_hash<>p_context or c.code_hash<>p_code then return false; end if;
 update private.email_challenges set consumed_at=now() where id=p_id;
 if c.actor is not null then
  insert into public.audit_log(actor,action,target) values(c.actor,(case when c.channel='sms' then 'sms_otp_verified:' else 'email_otp_verified:' end)||c.purpose,c.actor);
 end if;
 return true;
end; $$;

-- 6. Locking a number to an account once its code is entered.
create function private.verify_phone(p_user uuid,p_phone text) returns void
language plpgsql security definer set search_path='' as $$
declare old_phone text; old_verified boolean;
begin
 if p_phone !~ '^\+923[0-9]{9}$' then raise exception 'Enter a Pakistani mobile number'; end if;
 perform pg_advisory_xact_lock(7400182028);
 if exists(select 1 from public.identity_users where "phoneNumber"=p_phone and "phoneVerified" and id<>p_user)
 or exists(select 1 from private.released_phones where phone=p_phone and user_id<>p_user and released_at>now()-interval '30 days') then
  raise exception 'Phone number already linked to another account';
 end if;
 select "phoneNumber","phoneVerified" into old_phone,old_verified from public.identity_users where id=p_user for update;
 if not found then raise exception 'Not permitted'; end if;
 if old_verified and old_phone is distinct from p_phone then
  insert into private.released_phones(phone,user_id) values(old_phone,p_user) on conflict(phone,user_id) do update set released_at=now();
 end if;
 delete from private.released_phones where phone=p_phone and user_id=p_user;
 update public.identity_users set "phoneNumber"=p_phone,"phoneVerified"=true,"updatedAt"=now() where id=p_user;
 delete from private.released_phones where released_at<now()-interval '30 days';
 insert into public.audit_log(actor,action,target) values(p_user,'phone_verified',p_user);
end; $$;

-- A number typed in at sign-up or in settings, kept unverified until its code is entered.
create function private.set_pending_phone(p_user uuid,p_phone text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_phone !~ '^\+923[0-9]{9}$' then raise exception 'Enter a Pakistani mobile number'; end if;
 if exists(select 1 from public.identity_users where "phoneNumber"=p_phone and "phoneVerified" and id<>p_user) then
  raise exception 'Phone number already linked to another account';
 end if;
 update public.identity_users set "phoneNumber"=p_phone,"phoneVerified"=false,"updatedAt"=now() where id=p_user and not "phoneVerified";
end; $$;

-- Whether a number may be used for a new account (never says whose it is).
create function private.phone_available(p_phone text) returns boolean language sql stable security definer set search_path='' as $$
 select not exists(select 1 from public.identity_users where "phoneNumber"=p_phone and "phoneVerified")
  and not exists(select 1 from private.released_phones where phone=p_phone and released_at>now()-interval '30 days');
$$;

-- 7. Sending results: each attempt updates its sender; three failed codes in a row pause SMS.
create function private.sms_record_attempt(p_sender uuid,p_ok boolean,p_error text default null) returns void
language plpgsql security definer set search_path='' as $$
begin
 insert into private.sms_attempts(sender_id,ok) values(p_sender,p_ok);
 if p_sender is not null then
  update private.sms_senders set
   sent_count=sent_count+(case when p_ok then 1 else 0 end), failed_count=failed_count+(case when p_ok then 0 else 1 end),
   last_ok_at=case when p_ok then now() else last_ok_at end,
   last_error_at=case when p_ok then last_error_at else now() end,
   last_error=case when p_ok then last_error else left(coalesce(p_error,'Failed'),200) end, updated_at=now()
  where id=p_sender;
 end if;
 delete from private.sms_attempts where created_at<now()-interval '90 days';
end; $$;
-- Answers true when this failure has just paused SMS (the application then emails the administrator).
create function private.sms_record_outcome(p_ok boolean) returns boolean
language plpgsql security definer set search_path='' as $$
declare s private.sms_settings;
begin
 select * into s from private.sms_settings for update;
 if p_ok then update private.sms_settings set consecutive_failures=0; return false; end if;
 if s.paused_at is not null then update private.sms_settings set consecutive_failures=consecutive_failures+1; return false; end if;
 if s.consecutive_failures+1>=3 then
  update private.sms_settings set consecutive_failures=consecutive_failures+1,paused_at=now(),
   paused_reason='Paused automatically after 3 failed SMS in a row';
  insert into public.audit_log(actor,action) values(null,'sms_auto_paused');
  return true;
 end if;
 update private.sms_settings set consecutive_failures=consecutive_failures+1;
 return false;
end; $$;

-- 8. Administrator changes. Each takes the session so the database itself checks the administrator.
create function private.sms_save_settings(p_session uuid,p_enabled boolean,p_daily_cap integer) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=private.security_actor(p_session,true);
begin
 if p_daily_cap not between 1 and 10000 then raise exception 'Daily limit must be between 1 and 10000'; end if;
 -- Switching SMS on again also clears an automatic pause.
 update private.sms_settings set enabled=p_enabled,daily_cap=p_daily_cap,updated_at=now(),updated_by=actor_id,
  paused_at=case when p_enabled then null else paused_at end, paused_reason=case when p_enabled then null else paused_reason end,
  consecutive_failures=case when p_enabled then 0 else consecutive_failures end;
 insert into public.audit_log(actor,action) values(actor_id,'sms_settings_changed');
end; $$;
create function private.sms_save_sender(p_session uuid,p_id uuid,p_label text,p_device text,p_slot smallint,p_key text) returns uuid
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=private.security_actor(p_session,true); saved uuid;
begin
 if p_id is null then
  if p_key is null then raise exception 'Enter the API key'; end if;
  insert into private.sms_senders(label,device_id,sim_slot,api_key_encrypted) values(trim(p_label),nullif(p_device,''),p_slot,p_key) returning id into saved;
 else
  update private.sms_senders set label=trim(p_label),device_id=nullif(p_device,''),sim_slot=p_slot,
   api_key_encrypted=coalesce(p_key,api_key_encrypted),updated_at=now() where id=p_id returning id into saved;
  if saved is null then raise exception 'Sender not found'; end if;
 end if;
 insert into public.audit_log(actor,action,target) values(actor_id,'sms_sender_saved',saved);
 return saved;
end; $$;
create function private.sms_set_role(p_session uuid,p_id uuid,p_role text) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=private.security_actor(p_session,true); previous text;
begin
 if p_role not in ('active','backup','off') then raise exception 'Not permitted'; end if;
 select role into previous from private.sms_senders where id=p_id for update;
 if not found then raise exception 'Sender not found'; end if;
 -- Free this sender's role first (one active and one backup at most), then move the others:
 -- "Make active" turns the old active sender into the backup; swapping keeps both in use.
 update private.sms_senders set role='off' where id=p_id;
 if p_role='active' and previous='backup' then
  update private.sms_senders set role='backup',updated_at=now() where role='active';
 elsif p_role='active' and previous='off' then
  update private.sms_senders set role='off',updated_at=now() where role='backup';
  update private.sms_senders set role='backup',updated_at=now() where role='active';
 elsif p_role='backup' and previous='active' then
  update private.sms_senders set role='active',updated_at=now() where role='backup';
 elsif p_role='backup' then
  update private.sms_senders set role='off',updated_at=now() where role='backup';
 end if;
 update private.sms_senders set role=p_role,updated_at=now() where id=p_id;
 -- A working sender after an automatic pause: let codes flow again.
 if p_role='active' then update private.sms_settings set paused_at=null,paused_reason=null,consecutive_failures=0 where enabled; end if;
 insert into public.audit_log(actor,action,target) values(actor_id,'sms_sender_'||p_role,p_id);
end; $$;
create function private.sms_delete_sender(p_session uuid,p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=private.security_actor(p_session,true);
begin
 delete from private.sms_senders where id=p_id;
 insert into public.audit_log(actor,action,target) values(actor_id,'sms_sender_deleted',p_id);
end; $$;

revoke all on function private.test_phone(text),private.issue_sms_challenge(uuid,uuid,text,text,text,text,text),private.sms_needs_check(text),
 private.verify_phone(uuid,text),private.set_pending_phone(uuid,text),private.phone_available(text),
 private.sms_record_attempt(uuid,boolean,text),private.sms_record_outcome(boolean),private.sms_save_settings(uuid,boolean,integer),
 private.sms_save_sender(uuid,uuid,text,text,smallint,text),private.sms_set_role(uuid,uuid,text),private.sms_delete_sender(uuid,uuid) from public;
grant execute on function private.test_phone(text),private.issue_sms_challenge(uuid,uuid,text,text,text,text,text),private.sms_needs_check(text),
 private.verify_phone(uuid,text),private.set_pending_phone(uuid,text),private.phone_available(text),
 private.sms_record_attempt(uuid,boolean,text),private.sms_record_outcome(boolean),private.sms_save_settings(uuid,boolean,integer),
 private.sms_save_sender(uuid,uuid,text,text,smallint,text),private.sms_set_role(uuid,uuid,text),private.sms_delete_sender(uuid,uuid) to careathome_auth;

-- 9. Professionals need a verified mobile number before their first approval (patients and admins call them).
create or replace function public.verify_provider(p_provider uuid,p_status public.verification_status,p_reason text) returns void language plpgsql security definer set search_path='' as $$
declare p public.provider_profiles;
begin
 if not private.admin_allowed() then raise exception 'Administrator verification required'; end if;
 select * into p from public.provider_profiles where id=p_provider for update;
 if not found or length(trim(p_reason)) not between 3 and 500 then raise exception 'A decision reason is required'; end if;
 if not ((p.verification='Pending' and p_status in ('Verified','Rejected','Resubmission Required'))
  or (p.verification='Resubmission Required' and p_status='Rejected')
  or (p.verification='Verified' and p_status='Suspended') or (p.verification='Suspended' and p_status='Verified')) then
  raise exception 'Invalid verification transition';
 end if;
 if p_status='Verified' and (length(p.qualifications)<3 or cardinality(p.areas)=0 or not private.account_active(p.id)
  or not private.documents_complete(p.id,private.today()) or not exists(select 1 from public.provider_services where provider_id=p.id)) then
  raise exception 'Complete profile, service, accepted documents and registration checks required';
 end if;
 if p.verification='Pending' and p_status='Verified'
  and not exists(select 1 from public.identity_users where id=p.id and "phoneVerified") then
  raise exception 'The professional must verify a mobile number first';
 end if;
 update public.provider_profiles set verification=p_status where id=p.id;
 insert into public.verification_history(provider_id,status,actor,reason) values(p.id,p_status,auth.uid(),p_reason);
 if p_status='Suspended' then perform private.release_provider(p.id,p_reason); end if;
 perform private.audit('provider_'||replace(lower(p_status::text),' ','_'),p.id);
 perform private.notify(p.id,null,'Application update: '||p_status,'verification:'||gen_random_uuid());
end; $$;

-- Whether the signed-in person has a verified mobile number (for the "Add your number" card and approvals).
create function public.my_phone_status() returns table(has_phone boolean, verified boolean, masked text)
language sql stable security definer set search_path='' as $$
 select u."phoneNumber" is not null, u."phoneVerified",
  case when u."phoneNumber" is null then null else '0'||substr(u."phoneNumber",4,3)||' ••••'||right(u."phoneNumber",3) end
 from public.identity_users u where u.id=auth.uid();
$$;
-- Administrators see whether a professional's number is verified (not the number itself).
create function public.provider_phone_verified(p_provider uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select case when private.has_role('admin') then coalesce((select "phoneVerified" from public.identity_users where id=p_provider),false) end;
$$;
-- The review list: every professional's id with whether their number is verified (administrators only).
create function public.providers_phone_verified() returns table(provider_id uuid, verified boolean)
language sql stable security definer set search_path='' as $$
 select u.id, u."phoneVerified" from public.identity_users u join public.profiles p on p.id=u.id
 where p.role='provider' and private.has_role('admin');
$$;
revoke all on function public.my_phone_status(),public.provider_phone_verified(uuid),public.providers_phone_verified() from public;
grant execute on function public.my_phone_status(),public.provider_phone_verified(uuid),public.providers_phone_verified() to authenticated;

-- 10. Download my data includes the number; erasure removes it.
alter function public.my_data_export() set schema private;
alter function private.my_data_export() rename to my_data_export_v2;
revoke all on function private.my_data_export_v2() from public, authenticated;
create function public.my_data_export() returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb:=private.my_data_export_v2();
begin
 return jsonb_set(result,'{format}','"CareAtHome personal data export, version 3"')||jsonb_build_object('mobile',
  (select jsonb_build_object('number',u."phoneNumber",'verified',u."phoneVerified") from public.identity_users u where u.id=auth.uid()));
end; $$;
revoke all on function public.my_data_export() from public;
grant execute on function public.my_data_export() to authenticated;

alter function public.admin_complete_erasure(uuid) set schema private;
alter function private.admin_complete_erasure(uuid) rename to complete_erasure_v2;
revoke all on function private.complete_erasure_v2(uuid) from public, authenticated;
create function public.admin_complete_erasure(p_id uuid) returns text[]
language plpgsql security definer set search_path='' as $$
declare who uuid; paths text[];
begin
 select user_id into who from private.erasure_requests where id=p_id and status='Pending';
 paths:=private.complete_erasure_v2(p_id);  -- checks the administrator, the request and the closed account
 if who is not null then
  update public.identity_users set "phoneNumber"=null,"phoneVerified"=false where id=who;
  delete from private.released_phones where user_id=who;
 end if;
 return paths;
end; $$;
revoke all on function public.admin_complete_erasure(uuid) from public;
grant execute on function public.admin_complete_erasure(uuid) to authenticated;

-- 11. Security notices for accounts without an email address arrive as in-app notifications.
create function private.security_notice(p_user uuid,p_text text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if length(p_text) not between 3 and 300 then raise exception 'Not permitted'; end if;
 insert into public.notifications(user_id,title,body,event_key)
 values(p_user,'Security activity on your account',p_text||' If this was not you, change your password and contact support.','security:'||gen_random_uuid());
end; $$;
revoke all on function private.security_notice(uuid,text) from public;
grant execute on function private.security_notice(uuid,text) to careathome_auth;
