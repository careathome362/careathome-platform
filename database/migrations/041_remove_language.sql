-- The app is English only: Urdu and the per-person language setting are removed.

-- Same queue rules as 031, without the recipient's language.
drop function public.claim_emails();
create function public.claim_emails()
returns table(id uuid,email text,title text,body text,attempts integer,booking_id uuid)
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
 select c.id,u.email::text,n.title,n.body,c.attempts,n.booking_id
 from claimed c
 join public.notifications n on n.id=c.notification_id
 join public.identity_users u on u.id=n.user_id
 join public.profiles p on p.id=n.user_id;
end; $$;
revoke all on function public.claim_emails() from public;
grant execute on function public.claim_emails() to service_role,careathome_auth;

drop function public.set_language(text);
alter table public.profiles drop column language;
