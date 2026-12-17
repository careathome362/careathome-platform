-- Right to erasure (GDPR art. 17, Pakistan PDPB draft; Google Play account deletion). Closing an account
-- already disables it and keeps care and audit history. Now a person can also ask, when closing, for
-- their personal details to be deleted. The request is tracked; an administrator carries it out (or
-- refuses it with a reason, for example an open payment dispute), and both are audited.
-- What is deleted: name, email, sign-in methods, photo, contact numbers, home address and location,
-- emergency contacts, wellbeing check-ins, notifications, devices, identity and payout details, and
-- uploaded credential documents. What is kept, because health and finance records must be retained
-- (period to be set by the client, docs/CLIENT_DECISIONS.md): visits, care records and reports,
-- payments, earnings, support and concern history, chats, and the audit log, now under
-- "Deleted account" instead of a name.
create table private.erasure_requests(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id),
 requested_at timestamptz not null default now(),
 status text not null default 'Pending' check(status in ('Pending','Completed','Refused')),
 decided_by uuid references public.profiles(id),
 decided_at timestamptz,
 note text check(note is null or length(note) between 5 and 500)
);
create unique index erasure_one_pending on private.erasure_requests(user_id) where status='Pending';
revoke all on private.erasure_requests from public;

-- Called by the sign-in service after the password and email code are checked, like plain closure.
create function private.close_and_request_erasure(p_session uuid) returns void
language plpgsql security definer set search_path='' as $$
declare actor_id uuid;
begin
 select "userId" into actor_id from public.identity_sessions where id=p_session;
 perform private.close_own_account(p_session);
 insert into private.erasure_requests(user_id) values(actor_id) on conflict do nothing;
 insert into public.audit_log(actor,action,target) values(actor_id,'erasure_requested',actor_id);
end; $$;
revoke all on function private.close_and_request_erasure(uuid) from public;
grant execute on function private.close_and_request_erasure(uuid) to careathome_auth;

create function public.admin_erasure_requests()
returns table(id uuid,user_id uuid,name text,role text,requested_at timestamptz,status text,decided_at timestamptz,note text)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 return query select r.id,r.user_id,p.name,p.role::text,r.requested_at,r.status,r.decided_at,r.note
  from private.erasure_requests r join public.profiles p on p.id=r.user_id
  order by (r.status='Pending') desc,r.requested_at desc limit 200;
end; $$;

-- Carries out a pending request. Returns the storage paths of the person's documents so the app can
-- delete the files too.
create function public.admin_complete_erasure(p_id uuid) returns text[]
language plpgsql security definer set search_path='' as $$
declare req private.erasure_requests; paths text[];
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 select * into req from private.erasure_requests where id=p_id for update;
 if req.id is null or req.status<>'Pending' then raise exception 'This request is not waiting for a decision'; end if;
 if exists(select 1 from public.profiles where id=req.user_id and active) then raise exception 'The account must be closed first'; end if;

 select coalesce(array_agg(object_path),'{}') into paths from public.credentials where provider_id=req.user_id;
 -- Sign-in and identity
 delete from public.identity_sessions where "userId"=req.user_id;
 delete from public.identity_accounts where "userId"=req.user_id;
 delete from public.identity_two_factors where "userId"=req.user_id;
 delete from public.identity_passkeys where "userId"=req.user_id;
 delete from private.trusted_email_devices where actor=req.user_id;
 delete from private.email_challenges where actor=req.user_id;
 delete from private.account_links where actor=req.user_id;
 update public.identity_users set name='Deleted account',email='deleted-'||id||'@deleted.invalid',image=null,"emailVerified"=false,"updatedAt"=now()
  where id=req.user_id;
 update public.profiles set name='Deleted account' where id=req.user_id;
 -- Personal details
 delete from private.profile_photos where user_id=req.user_id;
 delete from private.push_subscriptions where user_id=req.user_id;
 delete from private.wellbeing_checkins where patient_id=req.user_id;
 delete from public.notifications where user_id=req.user_id;
 delete from public.chat_reads where user_id=req.user_id;
 delete from public.emergency_contacts where patient_id=req.user_id;
 update public.patient_profiles set address='',area='',home_lat=null,home_lng=null,home_accuracy_m=null,home_located_at=null,share_wellbeing=false,updated_at=now()
  where id=req.user_id;
 delete from public.provider_contacts where provider_id=req.user_id;
 delete from public.provider_registration where provider_id=req.user_id;
 delete from public.payout_accounts where provider_id=req.user_id;
 delete from public.availability where provider_id=req.user_id;
 delete from public.credentials where provider_id=req.user_id;
 delete from storage.objects where bucket_id='credentials' and name=any(paths);
 update public.provider_profiles set public_name='Deleted professional',bio='',qualifications='',specialisation='',languages='{}',areas='{}',gender=null
  where id=req.user_id;

 update private.erasure_requests set status='Completed',decided_by=auth.uid(),decided_at=now() where id=p_id;
 perform private.audit('erasure_completed',req.user_id);
 return paths;
end; $$;

create function public.admin_refuse_erasure(p_id uuid,p_note text) returns void
language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 if length(trim(coalesce(p_note,''))) not between 5 and 500 then raise exception 'Give the reason in 5 to 500 characters'; end if;
 update private.erasure_requests set status='Refused',decided_by=auth.uid(),decided_at=now(),note=trim(p_note)
  where id=p_id and status='Pending' returning user_id into target;
 if target is null then raise exception 'This request is not waiting for a decision'; end if;
 perform private.audit('erasure_refused',target);
end; $$;

revoke all on function public.admin_erasure_requests() from public;
revoke all on function public.admin_complete_erasure(uuid) from public;
revoke all on function public.admin_refuse_erasure(uuid,text) from public;
grant execute on function public.admin_erasure_requests() to authenticated;
grant execute on function public.admin_complete_erasure(uuid) to authenticated;
grant execute on function public.admin_refuse_erasure(uuid,text) to authenticated;
