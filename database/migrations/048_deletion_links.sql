-- Account deletion for people without the app (Google Play account deletion policy, GDPR art. 17).
-- A public web page takes an email address. If an active patient or professional account uses it, a
-- one-time link (30 minutes) is emailed; the page answers the same either way, so it never reveals
-- whether an address has an account. Opening the link and confirming closes the account and files an
-- erasure request for an administrator (migration 047), exactly like closing it in the app.
create table private.deletion_links(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id),
 token_hash text not null unique check(token_hash ~ '^[a-f0-9]{64}$'),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '30 minutes',
 consumed_at timestamptz
);
revoke all on private.deletion_links from public;

-- Returns true when a link was created (the caller then emails it). At most three links an hour per
-- account; the caller limits requests per network as well.
create function private.request_deletion_link(p_email text,p_token_hash text) returns boolean
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid token'; end if;
 select p.id into target from public.identity_users u join public.profiles p on p.id=u.id
  where u.email=lower(trim(coalesce(p_email,''))) and p.active and p.role::text<>'admin';
 if target is null then return false; end if;
 if (select count(*) from private.deletion_links where user_id=target and created_at>now()-interval '1 hour')>=3 then return false; end if;
 insert into private.deletion_links(user_id,token_hash) values(target,p_token_hash);
 insert into public.audit_log(actor,action,target) values(target,'deletion_link_sent',target);
 return true;
end; $$;

-- 'done', 'active_bookings' (the link stays usable) or 'invalid'.
create function private.confirm_deletion_link(p_token_hash text) returns text
language plpgsql security definer set search_path='' as $$
declare link private.deletion_links;
begin
 select l.* into link from private.deletion_links l join public.profiles p on p.id=l.user_id
  where l.token_hash=p_token_hash and l.consumed_at is null and l.expires_at>now() and p.active and p.role::text<>'admin'
  for update of l;
 if link.id is null then return 'invalid'; end if;
 if exists(select 1 from public.bookings where (patient_id=link.user_id or provider_id=link.user_id) and status::text not in ('Completed','Cancelled')) then
  return 'active_bookings';
 end if;
 update public.profiles set active=false where id=link.user_id;
 delete from public.identity_sessions where "userId"=link.user_id;
 delete from private.trusted_email_devices where actor=link.user_id;
 update private.email_challenges set revoked_at=now() where actor=link.user_id and consumed_at is null;
 update private.deletion_links set consumed_at=now() where user_id=link.user_id and consumed_at is null;
 insert into private.erasure_requests(user_id) values(link.user_id) on conflict do nothing;
 insert into public.audit_log(actor,action,target) values(link.user_id,'account_closed',link.user_id),(link.user_id,'erasure_requested',link.user_id);
 return 'done';
end; $$;

revoke all on function private.request_deletion_link(text,text) from public;
revoke all on function private.confirm_deletion_link(text) from public;
grant execute on function private.request_deletion_link(text,text) to careathome_auth;
grant execute on function private.confirm_deletion_link(text) to careathome_auth;
