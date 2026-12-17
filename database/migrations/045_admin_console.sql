-- Admin console upgrade (premium plan B8, Dec 2026): one search box across the service, bulk updates for
-- support conversations, and "mark all read" for everyone's notifications. All writes are audited.

-- Every unread notification of the caller becomes read; returns how many changed.
create function public.mark_all_notifications_read() returns integer
language plpgsql security definer set search_path='' as $$
declare changed integer;
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 update public.notifications set read_at=now() where user_id=auth.uid() and read_at is null;
 get diagnostics changed=row_count;
 return changed;
end; $$;

-- Administrators set one status on up to 100 support conversations at once.
create function public.admin_bulk_support_status(p_ids uuid[],p_status text) returns integer
language plpgsql security definer set search_path='' as $$
declare changed integer; item uuid;
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 if p_status not in ('Open','In review','Resolved') then raise exception 'Choose a valid status'; end if;
 if p_ids is null or cardinality(p_ids)=0 then raise exception 'Choose at least one conversation'; end if;
 if cardinality(p_ids)>100 then raise exception 'Choose at most 100 conversations at a time'; end if;
 update public.support_requests set status=p_status,updated_at=now() where id=any(p_ids) and status<>p_status;
 get diagnostics changed=row_count;
 foreach item in array p_ids loop
  if exists(select 1 from public.support_requests where id=item) then perform private.audit('support_updated',item); end if;
 end loop;
 return changed;
end; $$;

-- Administrators search people, professionals, visits, support and concerns by a few letters. The search
-- itself is written to the audit log (without the words searched, which may be personal).
create function public.admin_search(p_q text)
returns table(kind text,id uuid,title text,detail text,at timestamptz)
language plpgsql security definer set search_path='' as $$
declare q text; pattern text;
begin
 if not private.active_user() or not private.has_role('admin') then raise exception 'Not permitted'; end if;
 q:=trim(coalesce(p_q,''));
 if length(q)<2 or length(q)>100 then return; end if;
 pattern:='%'||replace(replace(replace(lower(q),'\','\\'),'%','\%'),'_','\_')||'%';
 perform private.audit('admin_search',null);
 return query
 (select 'professional'::text,p.id,p.public_name,p.profession::text||' · '||p.verification::text||' · '||array_to_string(p.areas,', '),pr.created_at
  from public.provider_profiles p join public.profiles pr on pr.id=p.id
  where lower(p.public_name) like pattern or lower(array_to_string(p.areas,' ')) like pattern
  order by p.public_name limit 8)
 union all
 (select 'person'::text,pr.id,pr.name,pr.role::text||' · '||u.email||case when pr.active then '' else ' · paused' end,pr.created_at
  from public.profiles pr join public.identity_users u on u.id=pr.id
  where lower(pr.name) like pattern or lower(u.email) like pattern
  order by pr.name limit 8)
 union all
 (select 'visit'::text,b.id,s.name||' · '||b.status::text,b.area||' · '||coalesce(pt.name,''),b.starts_at
  from public.bookings b join public.services s on s.id=b.service_id left join public.profiles pt on pt.id=b.patient_id
  where b.id::text like lower(q)||'%' or lower(b.area) like pattern or lower(coalesce(pt.name,'')) like pattern
  order by b.starts_at desc limit 8)
 union all
 (select 'support'::text,r.id,r.subject,r.status||' · '||coalesce(pr.name,''),r.created_at
  from public.support_requests r left join public.profiles pr on pr.id=r.user_id
  where lower(r.subject) like pattern or lower(coalesce(pr.name,'')) like pattern
  order by r.created_at desc limit 8)
 union all
 (select 'concern'::text,c.id,c.category||case when c.sos then ' · SOS' else '' end,c.status||' · '||coalesce(pr.name,''),c.created_at
  from public.concern_reports c left join public.profiles pr on pr.id=c.reporter
  where lower(c.category) like pattern or lower(coalesce(pr.name,'')) like pattern
  order by c.created_at desc limit 8);
end; $$;

revoke all on function public.mark_all_notifications_read(),public.admin_bulk_support_status(uuid[],text),public.admin_search(text) from public;
grant execute on function public.mark_all_notifications_read(),public.admin_bulk_support_status(uuid[],text),public.admin_search(text) to authenticated;
