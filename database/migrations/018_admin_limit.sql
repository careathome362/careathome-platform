-- Administrator access stays with a small, named group: at most three active administrators.
-- Enforced in the database so invitations, scripts and manual changes all follow the same rule.
create function private.admin_limit() returns integer language sql immutable set search_path='' as $$ select 3 $$;

create function private.enforce_admin_limit() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role='admin' and new.active and (tg_op='INSERT' or old.role<>'admin' or not old.active) then
  -- Serialise promotions so two concurrent acceptances cannot both take the last place.
  perform pg_advisory_xact_lock(hashtextextended('careathome:admin-limit',0));
  if (select count(*) from public.profiles where role='admin' and active and id<>new.id)>=private.admin_limit() then
   raise exception 'The administrator limit has been reached';
  end if;
 end if;
 return new;
end;
$$;
create trigger profiles_admin_limit before insert or update of role,active on public.profiles
for each row execute function private.enforce_admin_limit();

-- Same body as 010, plus the limit check: pending invitations count toward the limit.
create or replace function private.account_link_create(p_session uuid,p_kind text,p_email text,p_hash text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor_id uuid; link_id uuid; old_email text;
begin
 if p_kind not in ('email','admin') then raise exception 'Not permitted'; end if;
 actor_id:=private.security_actor(p_session,p_kind='admin');
 p_email:=lower(trim(p_email));
 perform pg_advisory_xact_lock(hashtextextended('account-link:'||p_kind||':'||actor_id::text,0));
 perform pg_advisory_xact_lock(hashtextextended('account-email:'||p_email,0));
 if (select count(*) from private.account_links where actor=actor_id and created_at>now()-interval '1 hour')>=10 then
  raise exception 'Too many requests. Try again later';
 end if;
 if exists(select 1 from public.identity_users where lower(email)=p_email) then
  raise exception 'Use a different email address';
 end if;
 if p_kind='admin' then
  perform pg_advisory_xact_lock(hashtextextended('careathome:admin-limit',0));
  if (select count(*) from public.profiles where role='admin' and active)
   + (select count(*) from private.account_links where kind='admin' and email<>p_email
      and consumed_at is null and revoked_at is null and expires_at>now())>=private.admin_limit() then
   raise exception 'The administrator limit has been reached';
  end if;
 end if;
 select email into old_email from public.identity_users where id=actor_id;
 update private.account_links set revoked_at=now() where consumed_at is null and revoked_at is null
 and ((p_kind='email' and kind='email' and actor=actor_id) or (p_kind='admin' and kind='admin' and email=p_email));
 insert into private.account_links(kind,actor,email,previous_email,token_hash,expires_at)
 values(p_kind,actor_id,p_email,case when p_kind='email' then old_email end,p_hash,
 now()+case when p_kind='email' then interval '30 minutes' else interval '24 hours' end) returning id into link_id;
 insert into public.audit_log(actor,action,target) values(actor_id,case when p_kind='admin' then 'admin_invitation_created' else 'email_change_requested' end,link_id);
 return link_id;
end;
$$;

revoke all on function private.admin_limit(),private.enforce_admin_limit() from public;

do $$
begin
 if (select count(*) from public.profiles where role='admin' and active)>private.admin_limit() then
  raise warning 'More than % active administrators exist. New administrators are refused until the count is reduced.', private.admin_limit();
 end if;
end;
$$;
