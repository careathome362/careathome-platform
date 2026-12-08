-- Doctor / reviewer and platform owner access (SRS v1.1 section 2.3, UC-09, UC-17, FR-080).
-- Nobody can register as either. A person registers normally; an administrator then changes that account's
-- role, with their password and an emailed code bound to the exact change (OTP purpose 'account-role').
-- Only accounts without any care history can change role, so no patient or professional data moves with it.

create function public.set_account_role(p_user uuid,p_role text) returns void language plpgsql security definer set search_path='' as $$
declare current public.account_role;
begin
 if not private.admin_allowed() or p_user=auth.uid() then raise exception 'Cannot modify this account'; end if;
 if p_role not in ('patient','doctor','owner') then raise exception 'Choose patient, doctor or owner'; end if;
 select role into current from public.profiles where id=p_user for update;
 if not found then raise exception 'Account not found'; end if;
 if current not in ('patient','doctor','owner') then raise exception 'Cannot modify this account'; end if;
 if exists(select 1 from public.bookings where patient_id=p_user)
  or exists(select 1 from public.provider_profiles where id=p_user)
  or exists(select 1 from public.session_records where patient_id=p_user)
  or exists(select 1 from public.reports where patient_id=p_user) then
  raise exception 'This account already has care history, so its role cannot change';
 end if;
 update public.profiles set role=p_role::public.account_role where id=p_user;
 -- A doctor no longer sees reports shared while the role was different.
 if p_role<>'doctor' then update public.report_doctor_shares set revoked_at=now() where doctor_id=p_user and revoked_at is null; end if;
 perform private.audit('account_role_'||p_role,p_user);
end; $$;

-- Patient -> doctor sharing: a reviewed report, to one doctor account by email, for 1 – 30 days, revocable.
create table public.report_doctor_shares (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.reports(id),
 doctor_id uuid not null references public.profiles(id),
 expires_at timestamptz not null,revoked_at timestamptz,
 opened_at timestamptz,created_at timestamptz not null default now()
);
create unique index report_doctor_shares_live on public.report_doctor_shares(report_id,doctor_id) where revoked_at is null;
alter table public.report_doctor_shares enable row level security;
create policy report_doctor_shares_read on public.report_doctor_shares for select to authenticated
 using (exists(select 1 from public.reports r where r.id=report_id and r.patient_id=(select auth.uid())));
grant select on public.report_doctor_shares to authenticated;

create function public.share_report_with_doctor(p_report uuid,p_email text,p_days integer) returns uuid language plpgsql security definer set search_path='' as $$
declare doctor uuid; result uuid;
begin
 if not private.has_role('patient') or not exists(select 1 from public.reports where id=p_report and patient_id=auth.uid() and reviewed_at is not null) then
  raise exception 'Review your own report before sharing';
 end if;
 if p_days is null or p_days not between 1 and 30 then raise exception 'Expiry must be within 30 days'; end if;
 select p.id into doctor from public.profiles p join public.identity_users u on u.id=p.id
  where lower(u.email)=lower(btrim(p_email)) and p.role='doctor' and p.active;
 -- The same answer whether or not the address exists, so patients cannot probe for accounts.
 if doctor is null then raise exception 'No doctor account uses that email address'; end if;
 update public.report_doctor_shares set revoked_at=now() where report_id=p_report and doctor_id=doctor and revoked_at is null;
 insert into public.report_doctor_shares(report_id,doctor_id,expires_at) values(p_report,doctor,now()+make_interval(days=>p_days)) returning id into result;
 perform private.notify(doctor,null,'A patient shared a care report with you','doctor-share:'||result);
 perform private.audit('report_shared_doctor',p_report);
 return result;
end; $$;
create function public.revoke_doctor_share(p_share uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 update public.report_doctor_shares s set revoked_at=now() where s.id=p_share and s.revoked_at is null
  and exists(select 1 from public.reports r where r.id=s.report_id and r.patient_id=auth.uid());
 if not found then raise exception 'Share not found'; end if;
 perform private.audit('report_doctor_share_revoked',p_share);
end; $$;

-- What a doctor sees: the reports currently shared with them, and one report at a time (each opening audited).
create function public.doctor_reports()
returns table(share_id uuid,report_id uuid,patient_name text,title text,period_start date,period_end date,expires_at timestamptz,opened_at timestamptz)
language sql stable security definer set search_path='' as $$
 select s.id,r.id,p.name,r.title,r.period_start,r.period_end,s.expires_at,s.opened_at
 from public.report_doctor_shares s join public.reports r on r.id=s.report_id join public.profiles p on p.id=r.patient_id
 where private.has_role('doctor') and s.doctor_id=auth.uid() and s.revoked_at is null and s.expires_at>now()
 order by s.created_at desc;
$$;
create function public.doctor_report(p_report uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare share public.report_doctor_shares; result jsonb;
begin
 select * into share from public.report_doctor_shares where report_id=p_report and doctor_id=auth.uid()
  and revoked_at is null and expires_at>now() and private.has_role('doctor') limit 1;
 if not found then raise exception 'Report not accessible'; end if;
 select to_jsonb(r)||jsonb_build_object('patient_name',p.name,'expires_at',share.expires_at) into result
  from public.reports r join public.profiles p on p.id=r.patient_id where r.id=p_report;
 update public.report_doctor_shares set opened_at=coalesce(opened_at,now()) where id=share.id;
 perform private.audit('report_opened_by_doctor',p_report);
 return result;
end; $$;

-- The platform owner's view: aggregate counts and money only, never names, addresses or care notes.
create function public.owner_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if not (private.has_role('owner') or private.admin_allowed()) then raise exception 'Not permitted'; end if;
 select jsonb_build_object(
  'patients',(select count(*) from public.profiles where role='patient' and active),
  'professionals',(select count(*) from public.provider_profiles),
  'verified_professionals',(select count(*) from public.provider_profiles where verification='Verified'),
  'pending_professionals',(select count(*) from public.provider_profiles where verification='Pending'),
  'bookings',(select count(*) from public.bookings),
  'completed',(select count(*) from public.bookings where status='Completed'),
  'cancelled',(select count(*) from public.bookings where status='Cancelled'),
  'upcoming',(select count(*) from public.bookings where status in ('Confirmed','In Progress') and starts_at>now()-interval '4 hours'),
  'average_rating',(select round(avg(rating),2) from public.reviews where visible),
  'reviews',(select count(*) from public.reviews where visible),
  'currency',(select currency from public.settings where id),
  'paid_minor',(select coalesce(sum(amount_minor),0) from public.payments where status='Paid'),
  'refunded_minor',(select coalesce(sum(amount_minor),0) from public.payments where status='Refunded'),
  'months',(select coalesce(jsonb_agg(x.m order by x.ym),'[]') from (
    select k.ym,jsonb_build_object('month',k.ym,'bookings',count(distinct k.id),
     'completed',count(distinct k.id) filter (where k.status='Completed'),
     'cancelled',count(distinct k.id) filter (where k.status='Cancelled'),
     'paid_minor',coalesce(sum(pay.amount_minor) filter (where pay.status='Paid'),0)) m
    from (select b.id,b.status,to_char(date_trunc('month',b.starts_at at time zone (select timezone from public.settings where id)),'YYYY-MM') as ym
          from public.bookings b where b.starts_at>=date_trunc('month',now())-interval '5 months') k
    left join public.payments pay on pay.booking_id=k.id
    group by k.ym) x)
 ) into result;
 return result;
end; $$;

-- Same body as 034, plus the 'account-role' purpose.
create or replace function private.issue_email_challenge(p_id uuid,p_actor uuid,p_email text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_purpose not in ('login','recover','password','email','admin','email-confirm','invite-accept','revoke-link','sessions','mfa-enroll',
  'mfa-disable','mfa-backup','settings','account','close-account','request-policy','account-role')
 or p_context !~ '^[a-f0-9]{64}$' or p_code !~ '^[a-f0-9]{64}$' or p_ip !~ '^[a-f0-9]{64}$' or length(p_email)>254 then return 'invalid'; end if;
 perform pg_advisory_xact_lock(7400182026);
 if exists(select 1 from private.email_challenges where email=p_email and created_at>now()-interval '60 seconds') then return 'cooldown'; end if;
 if (select count(*) from private.email_challenges where email=p_email and created_at>now()-interval '1 hour')>=10
 or (select count(*) from private.email_challenges where ip_hash=p_ip and created_at>now()-interval '1 hour')>=30
 or (p_email not like '%.test' and (select count(*) from private.email_challenges where email not like '%.test' and created_at>now()-interval '24 hours')>=300) then return 'limited'; end if;
 update private.email_challenges set revoked_at=now() where email=p_email and purpose=p_purpose and consumed_at is null and revoked_at is null;
 insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash) values(p_id,p_actor,p_email,p_purpose,p_context,p_code,p_ip);
 return 'created';
end; $$;

revoke all on function public.set_account_role(uuid,text),public.share_report_with_doctor(uuid,text,integer),public.revoke_doctor_share(uuid),
 public.doctor_reports(),public.doctor_report(uuid),public.owner_summary() from public,anon;
grant execute on function public.set_account_role(uuid,text),public.share_report_with_doctor(uuid,text,integer),public.revoke_doctor_share(uuid),
 public.doctor_reports(),public.doctor_report(uuid),public.owner_summary() to authenticated;
