-- SRS v1.1 FR-076: phone and browser push notifications, alongside in-app notifications and email.
-- A person turns them on per device in Settings. Each new in-app notification for that person is queued once
-- for every device they turned on; the server sends only its title (no care details on a lock screen,
-- SRS section 5 "avoid health details in previews"). A device the push service reports as gone is removed.

create table private.push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 endpoint text not null unique check(endpoint ~ '^https://' and length(endpoint)<=1000),
 p256dh text not null check(length(p256dh) between 40 and 200),
 auth text not null check(length(auth) between 10 and 100),
 created_at timestamptz not null default now()
);
create index push_subscriptions_user on private.push_subscriptions(user_id);
create table private.push_outbox (
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references public.notifications(id) on delete cascade,
 subscription_id uuid not null references private.push_subscriptions(id) on delete cascade,
 attempts integer not null default 0,next_attempt_at timestamptz not null default now(),
 delivered_at timestamptz,locked_until timestamptz,
 unique(notification_id,subscription_id)
);
create index push_outbox_pending on private.push_outbox(next_attempt_at) where delivered_at is null;

create function private.queue_push() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into private.push_outbox(notification_id,subscription_id)
  select new.id,s.id from private.push_subscriptions s where s.user_id=new.user_id
  on conflict do nothing;
 return new;
end; $$;
create trigger notifications_queue_push after insert on public.notifications for each row execute function private.queue_push();

create function public.save_push_subscription(p_endpoint text,p_p256dh text,p_auth text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if (select count(*) from private.push_subscriptions where user_id=auth.uid() and endpoint<>p_endpoint)>=10 then
  raise exception 'Turn off notifications on another device first';
 end if;
 -- The same device signed in as someone else now belongs to the new person.
 insert into private.push_subscriptions(user_id,endpoint,p256dh,auth) values(auth.uid(),p_endpoint,p_p256dh,p_auth)
 on conflict(endpoint) do update set user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,created_at=now();
end; $$;
create function public.remove_push_subscription(p_endpoint text) returns void language sql security definer set search_path='' as $$
 delete from private.push_subscriptions where endpoint=p_endpoint and user_id=auth.uid();
$$;
create function public.push_devices() returns integer language sql stable security definer set search_path='' as $$
 select count(*)::integer from private.push_subscriptions where user_id=auth.uid();
$$;

create function public.claim_pushes()
returns table(id uuid,subscription_id uuid,endpoint text,p256dh text,auth text,title text,booking_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 return query with batch as (
  select o.id from private.push_outbox o
  where o.delivered_at is null and o.next_attempt_at<=now() and (o.locked_until is null or o.locked_until<now())
   and o.attempts<5
  order by o.next_attempt_at for update skip locked limit 50
 ), claimed as (
  update private.push_outbox o set locked_until=now()+interval '2 minutes',attempts=o.attempts+1
  from batch b where o.id=b.id returning o.*
 )
 select c.id,s.id,s.endpoint,s.p256dh,s.auth,n.title,n.booking_id
 from claimed c join private.push_subscriptions s on s.id=c.subscription_id
 join public.notifications n on n.id=c.notification_id
 where n.created_at>now()-interval '2 days';
end; $$;
create function public.finish_push(p_id uuid,p_success boolean,p_gone boolean) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_gone then
  delete from private.push_subscriptions where id=(select subscription_id from private.push_outbox where id=p_id);
  return;
 end if;
 update private.push_outbox set delivered_at=case when p_success then now() end,locked_until=null,
  next_attempt_at=now()+interval '1 minute'*least(60,power(2,attempts)::integer) where id=p_id;
end; $$;

revoke all on function public.save_push_subscription(text,text,text),public.remove_push_subscription(text),public.push_devices(),
 public.claim_pushes(),public.finish_push(uuid,boolean,boolean),private.queue_push() from public,anon;
grant execute on function public.save_push_subscription(text,text,text),public.remove_push_subscription(text),public.push_devices() to authenticated;
grant execute on function public.claim_pushes(),public.finish_push(uuid,boolean,boolean) to service_role,careathome_auth;
