-- Phone sign-in on/off (December 25). The owner has no SMS budget yet, so the mobile number feature is
-- switched off: sign-up, sign-in and settings look as before, and professionals are approved without a
-- mobile number. All the code stays; an administrator turns it back on in SMS codes (password only).
alter table private.sms_settings add column phone_signin boolean not null default false;

create function private.phone_signin_on() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce((select phone_signin from private.sms_settings where id),false);
$$;
revoke all on function private.phone_signin_on() from public;
grant execute on function private.phone_signin_on() to careathome_auth;

create function private.sms_set_phone_signin(p_session uuid,p_on boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=private.security_actor(p_session,true);
begin
 update private.sms_settings set phone_signin=p_on,updated_at=now(),updated_by=actor_id where id;
 insert into public.audit_log(actor,action) values(actor_id,case when p_on then 'phone_signin_on' else 'phone_signin_off' end);
end; $$;
revoke all on function private.sms_set_phone_signin(uuid,boolean) from public;
grant execute on function private.sms_set_phone_signin(uuid,boolean) to careathome_auth;

-- The mobile number is needed for approval only while phone sign-in is on.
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
 if p.verification='Pending' and p_status='Verified' and private.phone_signin_on()
  and not exists(select 1 from public.identity_users where id=p.id and "phoneVerified") then
  raise exception 'The professional must verify a mobile number first';
 end if;
 update public.provider_profiles set verification=p_status where id=p.id;
 insert into public.verification_history(provider_id,status,actor,reason) values(p.id,p_status,auth.uid(),p_reason);
 if p_status='Suspended' then perform private.release_provider(p.id,p_reason); end if;
 perform private.audit('provider_'||replace(lower(p_status::text),' ','_'),p.id);
 perform private.notify(p.id,null,'Application update: '||p_status,'verification:'||gen_random_uuid());
end; $$;
