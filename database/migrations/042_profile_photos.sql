-- Optional profile photos for care professionals (user decision, 16 Dec 2026: optional, initials fallback).
-- The server re-encodes every upload to a small square WebP (metadata stripped) before it reaches here,
-- so the database only ever holds images it produced. A photo is visible wherever the professional's
-- public profile is visible (verified and active), and always to its owner and administrators.

create table private.profile_photos (
 user_id uuid primary key references public.profiles(id) on delete cascade,
 image bytea not null check(octet_length(image) between 100 and 200000),
 updated_at timestamptz not null default now()
);

create function public.save_profile_photo(p_image text) returns void language plpgsql security definer set search_path='' as $$
declare bytes bytea;
begin
 if not private.active_user() or not private.has_role('provider') then raise exception 'Not permitted'; end if;
 bytes := decode(p_image,'base64');
 -- RIFF....WEBP: only the server's own WebP output is accepted.
 if substring(bytes from 1 for 4)<>'\x52494646'::bytea or substring(bytes from 9 for 4)<>'\x57454250'::bytea then
  raise exception 'Choose a JPEG, PNG or WebP photo';
 end if;
 insert into private.profile_photos(user_id,image) values(auth.uid(),bytes)
 on conflict(user_id) do update set image=excluded.image,updated_at=now();
 insert into public.audit_log(actor,action,target) values(auth.uid(),'profile_photo_saved',auth.uid());
end; $$;

create function public.remove_profile_photo() returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 delete from private.profile_photos where user_id=auth.uid();
 insert into public.audit_log(actor,action,target) values(auth.uid(),'profile_photo_removed',auth.uid());
end; $$;

-- Base64 WebP, or null when there is no photo or the caller may not see it.
create function public.profile_photo(p_user uuid) returns text language sql stable security definer set search_path='' as $$
 select translate(encode(f.image,'base64'),E'\n','') from private.profile_photos f
 where f.user_id=p_user and (
  exists(select 1 from public.provider_profiles p where p.id=p_user and p.verification='Verified' and private.account_active(p.id))
  or (p_user=auth.uid() and private.active_user())
  or private.has_role('admin')
 );
$$;

create function public.has_profile_photo() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from private.profile_photos where user_id=auth.uid());
$$;

revoke all on function public.save_profile_photo(text),public.remove_profile_photo(),public.profile_photo(uuid),public.has_profile_photo() from public;
grant execute on function public.save_profile_photo(text),public.remove_profile_photo(),public.has_profile_photo() to authenticated;
grant execute on function public.profile_photo(uuid) to anon,authenticated;

-- Messages inbox: the same threads as before, plus the other person's id (for their photo) and the
-- visit's (or course's first) date, so several chats with the same professional can be told apart.
drop function public.chat_threads();
create function public.chat_threads()
returns table(thread_id uuid,kind text,title text,counterpart text,last_body text,last_at timestamptz,unread integer,read_only boolean,counterpart_id uuid,counterpart_role text,starts_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not private.active_user() then return; end if;
 return query
 with candidates as (
  select b.id as tid from public.bookings b
  where b.course_id is null and b.accepted_at is not null and (b.patient_id=auth.uid() or b.provider_id=auth.uid())
  union
  select b.course_id from public.bookings b
  where b.course_id is not null and b.accepted_at is not null and (b.patient_id=auth.uid() or b.provider_id=auth.uid())
 ),
 threads as (
  select c.tid,t.kind as t_kind,t.patient_id as t_patient,t.provider_id as t_provider,t.read_only as t_read_only
  from candidates c cross join lateral private.chat_thread(c.tid) t
  where auth.uid()=t.patient_id or auth.uid()=t.provider_id
 ),
 visible as (
  select th.tid,m.body as m_body,m.created_at as m_at,m.sender as m_sender
  from threads th join public.chat_messages m on m.thread_id=th.tid
  where auth.uid()=th.t_patient or m.provider_id=auth.uid()
 )
 select th.tid,th.t_kind,
  (select s.name from public.bookings b join public.services s on s.id=b.service_id where b.id=th.tid or b.course_id=th.tid limit 1),
  case when auth.uid()=th.t_patient then (select p.public_name from public.provider_profiles p where p.id=th.t_provider)
   else (select p.name from public.profiles p where p.id=th.t_patient) end,
  (select v.m_body from visible v where v.tid=th.tid order by v.m_at desc limit 1),
  (select max(v.m_at) from visible v where v.tid=th.tid),
  (select count(*)::integer from visible v where v.tid=th.tid and v.m_sender<>auth.uid()
    and v.m_at>coalesce((select r.last_read_at from public.chat_reads r where r.user_id=auth.uid() and r.thread_id=th.tid),'-infinity'::timestamptz)),
  th.t_read_only,
  case when auth.uid()=th.t_patient then th.t_provider else th.t_patient end,
  case when auth.uid()=th.t_patient then 'provider' else 'patient' end,
  (select min(b.starts_at) from public.bookings b where b.id=th.tid or b.course_id=th.tid)
 from threads th
 where not th.t_read_only or exists(select 1 from visible v where v.tid=th.tid)
 order by 6 desc nulls last;
end; $$;
revoke all on function public.chat_threads() from public;
grant execute on function public.chat_threads() to authenticated;
