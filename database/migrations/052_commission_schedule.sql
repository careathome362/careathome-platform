-- Commission schedule (supervisor's note, 17/12/2026: "admin can raise and lower it over time,
-- with a professional setup"). Marketplace practice:
--   * every rate has a start time, a reason and who set it, and the history is kept for good;
--   * a LOWER rate may start at once; a HIGHER rate needs at least 7 days' notice, so professionals
--     are never surprised; a scheduled change can be cancelled before it starts;
--   * every verified professional is notified (and emailed) when a change is scheduled;
--   * each visit keeps the rate in force when it was booked (unchanged from migration 028).
create table private.commission_rates(
 id uuid primary key default gen_random_uuid(),
 percent numeric(4,2) not null check(percent between 0 and 50),
 starts_at timestamptz not null,
 reason text not null check(length(trim(reason)) between 3 and 300),
 created_by uuid references public.profiles(id),
 created_at timestamptz not null default now(),
 cancelled_at timestamptz,
 cancelled_by uuid references public.profiles(id)
);
create index commission_rates_start on private.commission_rates(starts_at desc) where cancelled_at is null;
alter table private.commission_rates enable row level security;
revoke all on private.commission_rates from public;

-- Today's launch rate becomes the first entry, so the history starts complete.
insert into private.commission_rates(percent,starts_at,reason)
select commission_percent,'2026-01-01T00:00:00Z','Launch rate' from public.settings where id;

create function private.commission_at(p_at timestamptz) returns numeric
language sql stable security definer set search_path='' as $$
 select coalesce((select percent from private.commission_rates
  where cancelled_at is null and starts_at<=p_at order by starts_at desc,created_at desc limit 1),
  (select commission_percent from public.settings where id),0);
$$;
revoke all on function private.commission_at(timestamptz) from public;

create or replace function private.snapshot_commission() returns trigger language plpgsql security definer set search_path='' as $$
begin
 new.commission_percent:=private.commission_at(now());
 return new;
end; $$;

-- Rate, start, reason, and whether it is the one in force. Professionals see the same list
-- (without who set it); administrators also see who set or cancelled it.
create function public.commission_schedule()
returns table(id uuid,percent numeric,starts_at timestamptz,reason text,set_by text,created_at timestamptz,
 cancelled_at timestamptz,state text)
language plpgsql stable security definer set search_path='' as $$
declare admin boolean:=private.has_role('admin'); current_id uuid;
begin
 if not private.active_user() or not (admin or private.has_role('provider')) then raise exception 'Not permitted'; end if;
 select r.id into current_id from private.commission_rates r where r.cancelled_at is null and r.starts_at<=now()
  order by r.starts_at desc,r.created_at desc limit 1;
 return query select r.id,r.percent,r.starts_at,r.reason,
  case when admin then (select p.name from public.profiles p where p.id=r.created_by) end,
  r.created_at,r.cancelled_at,
  case when r.cancelled_at is not null then 'cancelled' when r.id=current_id then 'current'
   when r.starts_at>now() then 'scheduled' else 'past' end
 from private.commission_rates r
 where admin or r.cancelled_at is null
 order by r.starts_at desc,r.created_at desc limit 50;
end; $$;

create function public.schedule_commission(p_percent numeric,p_starts_at timestamptz,p_reason text)
returns uuid language plpgsql security definer set search_path='' as $$
declare now_rate numeric:=private.commission_at(now()); starts timestamptz:=greatest(coalesce(p_starts_at,now()),now());
 result uuid; who record; tz text; label text;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 if p_percent is null or p_percent not between 0 and 50 then raise exception 'Choose a commission from 0 to 50%%'; end if;
 if length(trim(coalesce(p_reason,''))) not between 3 and 300 then raise exception 'Give a reason of 3 to 300 characters'; end if;
 if starts>now()+interval '1 year' then raise exception 'Choose a start date within a year'; end if;
 if p_percent>private.commission_at(starts) and starts<now()+interval '7 days' then
  raise exception 'A higher commission needs at least 7 days notice';
 end if;
 if exists(select 1 from private.commission_rates where cancelled_at is null and starts_at>now()) then
  raise exception 'Cancel the scheduled change first';
 end if;
 insert into private.commission_rates(percent,starts_at,reason,created_by)
 values(p_percent,starts,trim(p_reason),auth.uid()) returning id into result;
 if starts<=now()+interval '1 minute' then
  update public.settings set commission_percent=p_percent where id;
 end if;
 select timezone into tz from public.settings where id;
 label:=to_char(starts at time zone coalesce(tz,'Asia/Karachi'),'DD Mon YYYY');
 for who in select p.id from public.provider_profiles p where p.verification='Verified' loop
  perform private.notify(who.id,null,
   case when starts<=now()+interval '1 minute' then 'CareAtHome commission is now '||trim(to_char(p_percent,'FM990.##'))||'% for new visits'
    else 'CareAtHome commission changes to '||trim(to_char(p_percent,'FM990.##'))||'% for visits booked from '||label end,
   'commission:'||result||':'||who.id);
 end loop;
 perform private.audit('commission_changed',result);
 return result;
end; $$;

create function public.cancel_commission_change(p_id uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r private.commission_rates; who record;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 update private.commission_rates set cancelled_at=now(),cancelled_by=auth.uid()
 where id=p_id and cancelled_at is null and starts_at>now() returning * into r;
 if not found then raise exception 'Only a change that has not started can be cancelled'; end if;
 for who in select p.id from public.provider_profiles p where p.verification='Verified' loop
  perform private.notify(who.id,null,'The planned commission change was cancelled','commission:'||r.id||':cancel:'||who.id);
 end loop;
 perform private.audit('commission_cancelled',r.id);
end; $$;

-- The old one-step setter now records a change that starts at once (same notice rules).
create or replace function public.set_commission(p_percent numeric) returns void
language plpgsql security definer set search_path='' as $$
begin
 if p_percent is not distinct from private.commission_at(now()) then return; end if;
 perform public.schedule_commission(p_percent,now(),'Changed in settings');
end; $$;

-- What is in force now, for screens that show the current rate.
create function public.current_commission() returns numeric
language sql stable security definer set search_path='' as $$
 select private.commission_at(now()) where private.active_user();
$$;

revoke all on function public.commission_schedule(),public.schedule_commission(numeric,timestamptz,text),
 public.cancel_commission_change(uuid),public.current_commission() from public;
grant execute on function public.commission_schedule(),public.schedule_commission(numeric,timestamptz,text),
 public.cancel_commission_change(uuid),public.current_commission() to authenticated;
