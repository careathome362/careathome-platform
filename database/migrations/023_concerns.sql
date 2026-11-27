-- "Report a concern" (SRS v1.0 FR-041, FR-042, FR-049, NFR-010): reports about a visit, a care
-- course or a chat, triaged by administrators with safety concerns first. The reported person
-- never sees the report; administrators read a reported chat only through its report, audited.

create table public.concern_reports (
 id uuid primary key default gen_random_uuid(),
 reporter uuid not null references public.profiles(id),
 category text not null check(category in ('Safety concern','Professional conduct','Service quality','Payment','Privacy','Inappropriate message','Other')),
 description text not null check(length(description) between 10 and 2000),
 booking_id uuid references public.bookings(id),
 course_id uuid references public.care_courses(id),
 thread_id uuid,
 status text not null default 'Open' check(status in ('Open','In review','Resolved','Dismissed')),
 outcome text check(outcome is null or length(outcome) between 3 and 1000),
 urgent boolean not null default false,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(num_nonnulls(booking_id,course_id,thread_id)<=1)
);
create index concern_reports_queue on public.concern_reports(urgent desc,created_at desc);
create index concern_reports_reporter on public.concern_reports(reporter,created_at desc);
create table public.concern_notes (
 id uuid primary key default gen_random_uuid(),
 report_id uuid not null references public.concern_reports(id),
 author uuid not null references public.profiles(id),
 body text not null check(length(body) between 3 and 2000),
 created_at timestamptz not null default now()
);
alter table public.concern_reports enable row level security;
alter table public.concern_notes enable row level security;
create policy concern_reports_read on public.concern_reports for select to authenticated using(
 private.active_user() and (reporter=auth.uid() or private.has_role('admin')));
create policy concern_notes_read on public.concern_notes for select to authenticated using(
 private.active_user() and private.has_role('admin'));
revoke all on public.concern_reports,public.concern_notes from public,anon,authenticated;
grant select on public.concern_reports,public.concern_notes to authenticated;

create function public.report_concern(p_category text,p_description text,p_booking uuid default null,
 p_course uuid default null,p_thread uuid default null) returns uuid
language plpgsql security definer set search_path='' as $$
declare report uuid; t record; a record; content text:=trim(coalesce(p_description,''));
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if p_category is null or p_category not in ('Safety concern','Professional conduct','Service quality','Payment','Privacy','Inappropriate message','Other')
 or length(content) not between 10 and 2000 then
  raise exception 'Choose a category and describe the concern in 10 to 2,000 characters';
 end if;
 if num_nonnulls(p_booking,p_course,p_thread)>1 then raise exception 'Not permitted'; end if;
 if p_booking is not null and not exists(select 1 from public.bookings b where b.id=p_booking
  and (b.patient_id=auth.uid() or (b.provider_id=auth.uid() and b.accepted_at is not null))) then
  raise exception 'You can only report visits, courses or chats you are part of';
 end if;
 if p_course is not null and not exists(select 1 from public.care_courses c where c.id=p_course and (c.patient_id=auth.uid()
  or exists(select 1 from public.bookings b where b.course_id=c.id and b.provider_id=auth.uid() and b.accepted_at is not null))) then
  raise exception 'You can only report visits, courses or chats you are part of';
 end if;
 if p_thread is not null then
  select * into t from private.chat_thread(p_thread);
  if not found or (auth.uid() is distinct from t.patient_id and (t.provider_id is null or auth.uid() is distinct from t.provider_id)) then
   raise exception 'You can only report visits, courses or chats you are part of';
  end if;
 end if;
 if (select count(*) from public.concern_reports r where r.reporter=auth.uid() and r.created_at>now()-interval '24 hours')>=5 then
  raise exception 'You can report at most 5 concerns a day';
 end if;
 insert into public.concern_reports(reporter,category,description,booking_id,course_id,thread_id,urgent)
 values(auth.uid(),p_category,content,p_booking,p_course,p_thread,p_category='Safety concern') returning id into report;
 perform private.notify(auth.uid(),p_booking,'We received your report','concern:'||report||':received');
 if p_category='Safety concern' then
  for a in select p.id from public.profiles p where p.role='admin' and p.active loop
   perform private.notify(a.id,p_booking,'Urgent safety concern reported','concern:'||report||':urgent:'||a.id);
  end loop;
 end if;
 perform private.audit('concern_reported',report);
 return report;
end; $$;

create function public.update_concern(p_report uuid,p_status text,p_outcome text default null) returns void
language plpgsql security definer set search_path='' as $$
declare r public.concern_reports;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select * into r from public.concern_reports where id=p_report for update;
 if not found or not ((r.status='Open' and p_status in ('In review','Resolved','Dismissed'))
  or (r.status='In review' and p_status in ('Resolved','Dismissed'))) then
  raise exception 'Invalid status change';
 end if;
 if p_status in ('Resolved','Dismissed') and length(trim(coalesce(p_outcome,''))) not between 3 and 1000 then
  raise exception 'An outcome note is required';
 end if;
 update public.concern_reports set status=p_status,updated_at=now(),
  outcome=case when p_status in ('Resolved','Dismissed') then trim(p_outcome) else outcome end where id=r.id;
 perform private.notify(r.reporter,r.booking_id,'Update on your report: '||p_status,'concern:'||r.id||':'||p_status);
 perform private.audit('concern_updated',r.id);
end; $$;

create function public.add_concern_note(p_report uuid,p_body text) returns uuid language plpgsql security definer set search_path='' as $$
declare note uuid;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if not exists(select 1 from public.concern_reports where id=p_report) then raise exception 'Not permitted'; end if;
 insert into public.concern_notes(report_id,author,body) values(p_report,auth.uid(),trim(p_body)) returning id into note;
 perform private.audit('concern_note_added',p_report);
 return note;
end; $$;

-- Administrators read a reported chat only through its report; every opening is audited.
create function public.reported_chat(p_report uuid) returns table(sender_name text,body text,created_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare r public.concern_reports;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 select * into r from public.concern_reports where id=p_report;
 if not found then raise exception 'Not permitted'; end if;
 perform private.audit('reported_chat_viewed',r.id);
 if r.thread_id is null then return; end if;
 return query select p.name,m.body,m.created_at from public.chat_messages m join public.profiles p on p.id=m.sender
  where m.thread_id=r.thread_id order by m.created_at,m.id;
end; $$;

revoke all on function public.report_concern(text,text,uuid,uuid,uuid),public.update_concern(uuid,text,text),
 public.add_concern_note(uuid,text),public.reported_chat(uuid) from public;
grant execute on function public.report_concern(text,text,uuid,uuid,uuid),public.update_concern(uuid,text,text),
 public.add_concern_note(uuid,text),public.reported_chat(uuid) to authenticated;
