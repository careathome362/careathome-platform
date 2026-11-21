-- Care courses (SRS v1.0 FR-029 – FR-033, BR-006): a planned series of home visits booked upfront.
-- A course row holds the plan; every visit is an ordinary booking linked by course_id, so records,
-- payments, reminders and the double-booking constraint keep working per visit.

create table public.care_courses (
 id uuid primary key default gen_random_uuid(),
 patient_id uuid not null references public.patient_profiles(id),
 service_id uuid not null references public.services(id),
 planned_visits integer not null check(planned_visits between 2 and 12),
 weekdays smallint[] not null,
 first_start timestamptz not null,
 request_key uuid not null,
 created_at timestamptz not null default now(),
 unique(patient_id,request_key)
);
alter table public.care_courses enable row level security;
grant select on public.care_courses to authenticated;

alter table public.bookings add column course_id uuid references public.care_courses(id);
create index bookings_course on public.bookings(course_id) where course_id is not null;

-- Weekly schedule in the service timezone: the first start, then each following listed weekday at
-- the same local time. Used by the booking form preview and by the request, so both agree.
create function public.course_schedule(p_first_start timestamptz,p_weekdays integer[],p_visits integer) returns timestamptz[]
language plpgsql stable security definer set search_path='' as $$
declare tz text; days integer[]; d timestamp; result timestamptz[]:='{}';
begin
 select array_agg(distinct x order by x) into days from unnest(coalesce(p_weekdays,'{}'::integer[])) x;
 if days is null or cardinality(days) not between 1 and 3 or exists(select 1 from unnest(days) x where x not between 1 and 7) then
  raise exception 'Choose 1 to 3 weekdays';
 end if;
 if p_visits is null or p_visits not between 2 and 12 then raise exception 'Choose 2 to 12 visits'; end if;
 select timezone into tz from public.settings where id;
 d:=p_first_start at time zone tz;
 if not (extract(isodow from d)::integer=any(days)) then raise exception 'Start on one of the chosen weekdays'; end if;
 while cardinality(result)<p_visits loop
  if extract(isodow from d)::integer=any(days) then result:=result||(d at time zone tz); end if;
  d:=d+interval '1 day';
 end loop;
 if result[p_visits]>now()+interval '180 days' then raise exception 'Choose a course within 180 days'; end if;
 return result;
end; $$;

revoke all on function public.course_schedule(timestamptz,integer[],integer) from public;
grant execute on function public.course_schedule(timestamptz,integer[],integer) to authenticated;
