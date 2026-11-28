-- Notification emails are now delivered by the live site itself, just after each action and by the daily
-- job, using the sign-in role (careathome_auth). Until now only the old service role could read the queue,
-- so nothing on the live site ever sent these emails.

-- Emails queued before delivery was switched on are stale: never send them.
update private.email_outbox
set attempts=8,locked_until=null,last_error='Skipped: queued before delivery was switched on'
where delivered_at is null;

-- Same queue rules as 004, plus the recipient's language and the visit, so each email can link to it.
drop function public.claim_emails();
create function public.claim_emails()
returns table(id uuid,email text,title text,body text,attempts integer,language text,booking_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 return query with batch as (
  select o.id from private.email_outbox o
  where o.delivered_at is null and o.next_attempt_at<=now() and (o.locked_until is null or o.locked_until<now()) and o.attempts<8
  order by o.next_attempt_at for update skip locked limit 20
 ), claimed as (
  update private.email_outbox o set locked_until=now()+interval '2 minutes',attempts=o.attempts+1
  from batch b where o.id=b.id returning o.*
 )
 select c.id,u.email::text,n.title,n.body,c.attempts,p.language,n.booking_id
 from claimed c
 join public.notifications n on n.id=c.notification_id
 join public.identity_users u on u.id=n.user_id
 join public.profiles p on p.id=n.user_id;
end; $$;

revoke all on function public.claim_emails(),public.finish_email(uuid,boolean),public.enqueue_reminders() from public;
grant execute on function public.claim_emails(),public.finish_email(uuid,boolean),public.enqueue_reminders()
 to service_role,careathome_auth;
