-- Changing the open-request and cancellation policy (fees, strikes, timing) needs the administrator's
-- password and an emailed code bound to the exact numbers, like the other administrator settings.
-- Same body as 011, plus the 'request-policy' purpose.
create or replace function private.issue_email_challenge(p_id uuid,p_actor uuid,p_email text,p_purpose text,p_context text,p_code text,p_ip text)
returns text language plpgsql security definer set search_path='' as $$
begin
 if p_purpose not in ('login','recover','password','email','admin','email-confirm','invite-accept','revoke-link','sessions','mfa-enroll',
  'mfa-disable','mfa-backup','settings','account','close-account','request-policy')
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
