-- Security alerts (HIPAA 164.308(a)(1)(ii)(D) information system activity review, 164.308(a)(6)
-- incident response; ASVS 7.2). Selected audit events, and unusual bursts of personal-data viewing,
-- become a notification and an email for every active administrator. Alerts never contain personal
-- details, only what happened and when; the audit log has the rest.
create function private.alert_admins(p_title text,p_body text,p_key text) returns void
language plpgsql security definer set search_path='' as $$
declare a record; nid uuid;
begin
 for a in select id from public.profiles where role='admin' and active loop
  insert into public.notifications(user_id,title,body,event_key)
  values(a.id,p_title,p_body,p_key||':'||a.id)
  on conflict(event_key) do nothing returning id into nid;
  if nid is not null then insert into private.email_outbox(notification_id) values(nid); end if;
 end loop;
end; $$;
revoke all on function private.alert_admins(text,text,text) from public;

create function private.security_alert() returns trigger
language plpgsql security definer set search_path='' as $$
declare who text; recent integer;
begin
 select coalesce(name,'Someone') into who from public.profiles where id=new.actor;
 who:=coalesce(who,'Someone');
 if new.action='admin_invitation_created' then
  perform private.alert_admins('Security: administrator invited',who||' invited a new administrator. If this was not expected, revoke it in Settings & security.','security:'||new.id);
 elsif new.action='admin_invitation_accepted' then
  perform private.alert_admins('Security: new administrator',who||' accepted an administrator invitation and now has full access.','security:'||new.id);
 elsif new.action like 'account_role\_%' then
  perform private.alert_admins('Security: account role changed',who||' changed an account''s role ('||substr(new.action,14)||'). Check People & access.','security:'||new.id);
 elsif new.action in ('settings_updated','commission_changed') then
  perform private.alert_admins('Security: service settings changed',who||' changed the service settings. Check the audit log if this was not expected.','security:'||new.id);
 elsif new.action='erasure_requested' then
  perform private.alert_admins('Privacy: deletion request','Someone closed their account and asked for their personal details to be deleted. Decide it on Privacy requests.','security:'||new.id);
 elsif new.action='sign_in_throttled' then
  -- At most one alert an hour, however many attempts are refused.
  perform private.alert_admins('Security: many failed sign-ins','Repeated sign-in attempts were refused by the rate limit. This can be a password-guessing attack; check the audit log.','security:throttle:'||to_char(date_trunc('hour',now()),'YYYYMMDDHH24'));
 elsif new.action in ('admin_search','registration_viewed','payout_account_viewed','emergency_contacts_viewed','reported_chat_viewed','report_opened_by_doctor') and new.actor is not null then
  select count(*) into recent from public.audit_log
   where actor=new.actor and created_at>now()-interval '1 hour'
   and action in ('admin_search','registration_viewed','payout_account_viewed','emergency_contacts_viewed','reported_chat_viewed','report_opened_by_doctor');
  if recent=40 then
   perform private.alert_admins('Security: unusual data access',who||' viewed personal information 40 times in the last hour. Check the audit log to make sure this was expected.','security:burst:'||new.actor||':'||to_char(date_trunc('hour',now()),'YYYYMMDDHH24'));
  end if;
 end if;
 return null;
end; $$;
create trigger security_alert after insert on public.audit_log for each row execute function private.security_alert();

-- Lets the sign-in service record a refused attempt (no account is named).
create function private.note_sign_in_throttled() returns void
language sql security definer set search_path='' as $$
 insert into public.audit_log(actor,action,target) values(null,'sign_in_throttled',null);
$$;
revoke all on function private.note_sign_in_throttled() from public;
grant execute on function private.note_sign_in_throttled() to careathome_auth;

-- The burst check (and the audit screens) look up one person's recent activity.
create index audit_log_actor_time on public.audit_log(actor,created_at desc);
