-- Patient–professional chat (SRS v1.0 FR-034, FR-035, FR-038): one thread per single visit and one
-- per care course, open once the professional accepts, participants only. Clients have no direct
-- access to these tables; every read and write goes through the functions below.

create table public.chat_messages (
 id uuid primary key default gen_random_uuid(),
 thread_id uuid not null,
 kind text not null check(kind in ('visit','course')),
 patient_id uuid not null references public.profiles(id),
 provider_id uuid not null references public.profiles(id),
 sender uuid not null references public.profiles(id),
 body text not null check(length(body) between 1 and 2000),
 created_at timestamptz not null default clock_timestamp()
);
create index chat_messages_thread on public.chat_messages(thread_id,created_at,id);
create table public.chat_reads (
 user_id uuid not null references public.profiles(id),
 thread_id uuid not null,
 last_read_at timestamptz not null,
 primary key(user_id,thread_id)
);
alter table public.chat_messages enable row level security;
alter table public.chat_reads enable row level security;
revoke all on public.chat_messages,public.chat_reads from public,anon,authenticated;

-- A thread is a booking without a course, or a course. Its professional is the current accepted one.
create function private.chat_thread(p_thread uuid)
returns table(kind text,patient_id uuid,provider_id uuid,accepted boolean,read_only boolean)
language plpgsql stable security definer set search_path='' as $$
declare c public.care_courses; b public.bookings; latest public.bookings;
begin
 select * into c from public.care_courses where id=p_thread;
 if found then
  select * into latest from public.bookings v where v.course_id=c.id and v.accepted_at is not null and v.status<>'Cancelled'
  order by v.starts_at desc limit 1;
  return query select 'course'::text,c.patient_id,latest.provider_id,latest.id is not null,
   not exists(select 1 from public.bookings v where v.course_id=c.id and v.status not in ('Completed','Cancelled'))
   and coalesce((select max(h.created_at) from public.booking_history h join public.bookings v on v.id=h.booking_id where v.course_id=c.id),now())
    <now()-interval '7 days';
  return;
 end if;
 select * into b from public.bookings where id=p_thread and course_id is null;
 if found then
  return query select 'visit'::text,b.patient_id,case when b.accepted_at is not null then b.provider_id end,b.accepted_at is not null,
   b.status in ('Completed','Cancelled')
   and coalesce((select max(h.created_at) from public.booking_history h where h.booking_id=b.id),now())<now()-interval '7 days';
 end if;
end; $$;

create function public.send_message(p_thread uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare t record; recipient uuid; message uuid; sender_name text; content text:=trim(coalesce(p_body,''));
begin
 select * into t from private.chat_thread(p_thread);
 if not found then raise exception 'Chat is not available here'; end if;
 if not private.active_user() or (auth.uid() is distinct from t.patient_id and (t.provider_id is null or auth.uid() is distinct from t.provider_id)) then
  raise exception 'Not permitted';
 end if;
 if not t.accepted then raise exception 'Chat opens once the professional accepts'; end if;
 if t.read_only then raise exception 'This chat is closed'; end if;
 if length(content) not between 1 and 2000 then raise exception 'Write a message of up to 2,000 characters'; end if;
 insert into public.chat_messages(thread_id,kind,patient_id,provider_id,sender,body)
 values(p_thread,t.kind,t.patient_id,t.provider_id,auth.uid(),content) returning id into message;
 insert into public.chat_reads(user_id,thread_id,last_read_at) values(auth.uid(),p_thread,clock_timestamp())
 on conflict(user_id,thread_id) do update set last_read_at=excluded.last_read_at;
 recipient:=case when auth.uid()=t.patient_id then t.provider_id else t.patient_id end;
 -- At most one in-app notification per chat per person every 10 minutes.
 if not exists(select 1 from public.notifications n where n.user_id=recipient and n.event_key like 'chat:'||p_thread||':%'
  and n.created_at>now()-interval '10 minutes') then
  select p.name into sender_name from public.profiles p where p.id=auth.uid();
  insert into public.notifications(user_id,booking_id,course_id,title,body,event_key)
  values(recipient,case when t.kind='visit' then p_thread end,case when t.kind='course' then p_thread end,
   'New message from '||sender_name,'Open the chat to reply.','chat:'||p_thread||':'||recipient||':'||gen_random_uuid());
 end if;
 return message;
end; $$;

-- The patient sees the whole thread; a professional sees only messages from their own assignment.
create function public.chat_messages_for(p_thread uuid,p_after timestamptz default null)
returns table(id uuid,sender_name text,mine boolean,body text,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare t record;
begin
 select * into t from private.chat_thread(p_thread);
 if not found or not private.active_user() then return; end if;
 if auth.uid() is distinct from t.patient_id and (t.provider_id is null or auth.uid() is distinct from t.provider_id) then return; end if;
 return query
 select x.id,x.sender_name,x.mine,x.body,x.created_at from (
  select m.id,p.name as sender_name,m.sender=auth.uid() as mine,m.body,m.created_at
  from public.chat_messages m join public.profiles p on p.id=m.sender
  where m.thread_id=p_thread and (p_after is null or m.created_at>p_after)
  and (auth.uid()=t.patient_id or m.provider_id=auth.uid())
  order by m.created_at desc,m.id desc limit 200) x
 order by x.created_at,x.id;
end; $$;

revoke all on function private.chat_thread(uuid) from public;
revoke all on function public.send_message(uuid,text),public.chat_messages_for(uuid,timestamptz) from public;
grant execute on function public.send_message(uuid,text),public.chat_messages_for(uuid,timestamptz) to authenticated;

create function public.mark_chat_read(p_thread uuid) returns void language plpgsql security definer set search_path='' as $$
declare t record;
begin
 select * into t from private.chat_thread(p_thread);
 if not found or not private.active_user()
 or (auth.uid() is distinct from t.patient_id and (t.provider_id is null or auth.uid() is distinct from t.provider_id)) then return; end if;
 insert into public.chat_reads(user_id,thread_id,last_read_at) values(auth.uid(),p_thread,clock_timestamp())
 on conflict(user_id,thread_id) do update set last_read_at=excluded.last_read_at;
end; $$;

-- The caller's chats: open ones, and closed ones that have messages, newest activity first.
create function public.chat_threads()
returns table(thread_id uuid,kind text,title text,counterpart text,last_body text,last_at timestamptz,unread integer,read_only boolean)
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
  th.t_read_only
 from threads th
 where not th.t_read_only or exists(select 1 from visible v where v.tid=th.tid)
 order by 6 desc nulls last;
end; $$;

revoke all on function public.mark_chat_read(uuid),public.chat_threads() from public;
grant execute on function public.mark_chat_read(uuid),public.chat_threads() to authenticated;
