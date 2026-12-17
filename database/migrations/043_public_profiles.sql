-- Rich public profiles and a calendar-style booking flow (premium plan B2/B3, Dec 2026).
-- Everything here is read-only and limited to professionals who are Verified and active, the same rule
-- as discover_providers. Patients who wrote reviews are never named: a review shows only its stars,
-- words and month (data minimisation, GDPR art. 5(1)(c) / HIPAA minimum necessary).

-- One professional's public profile, with the trust signals the profile page shows.
create function public.provider_profile(p_provider uuid)
returns table(id uuid,public_name text,profession public.profession,qualifications text,experience_years integer,
 specialisation text,areas text[],bio text,demo boolean,rating numeric,review_count bigint,services jsonb,gender text,
 documents_checked boolean,completed_visits bigint,member_since date,stars jsonb)
language sql stable security definer set search_path='' as $$
 select p.id,p.public_name,p.profession,p.qualifications,p.experience_years,p.specialisation,p.areas,p.bio,p.demo,
 (select round(avg(r.rating),1) from public.reviews r where r.provider_id=p.id and r.visible),
 (select count(*) from public.reviews r where r.provider_id=p.id and r.visible),
 (select coalesce(jsonb_agg(jsonb_build_object('id',s.id,'name',s.name,'description',s.description,'price_minor',s.price_minor,
   'currency',s.currency,'duration_minutes',s.duration_minutes) order by s.price_minor,s.name),'[]')
  from public.provider_services ps join public.services s on s.id=ps.service_id where ps.provider_id=p.id and s.active),
 p.gender,
 private.documents_complete(p.id,private.today()),
 (select count(*) from public.bookings b where b.provider_id=p.id and b.status='Completed'),
 (select (pr.created_at at time zone (select timezone from public.settings where id))::date from public.profiles pr where pr.id=p.id),
 (select jsonb_build_object('5',count(*) filter(where r.rating=5),'4',count(*) filter(where r.rating=4),'3',count(*) filter(where r.rating=3),
   '2',count(*) filter(where r.rating=2),'1',count(*) filter(where r.rating=1)) from public.reviews r where r.provider_id=p.id and r.visible)
 from public.provider_profiles p
 where p.id=p_provider and p.verification='Verified' and private.account_active(p.id);
$$;

-- The latest visible reviews of a verified professional, newest first, without the reviewer's identity.
create function public.provider_reviews(p_provider uuid,p_limit integer default 6)
returns table(id uuid,rating integer,comment text,reviewed_on date)
language sql stable security definer set search_path='' as $$
 select r.id,r.rating,r.comment,(r.created_at at time zone (select timezone from public.settings where id))::date
 from public.reviews r join public.provider_profiles p on p.id=r.provider_id
 where r.provider_id=p_provider and r.visible and p.verification='Verified' and private.account_active(p.id)
 order by r.created_at desc
 limit least(greatest(coalesce(p_limit,6),1),20);
$$;

-- The next start times (every 30 minutes) when a verified professional could take this service, using the
-- same eligibility rule as a direct request: inside their availability, outside time off and confirmed
-- visits plus travel buffer, with current credentials. Starts at least the minimum notice from now.
-- Read-only and public like the profile itself: it shows when someone is free, never who booked them.
create function public.provider_open_times(p_provider uuid,p_service uuid default null,p_days integer default 7)
returns table(starts_at timestamptz)
language sql stable security definer set search_path='' as $$
 with cfg as (
  select travel_buffer_minutes,min_notice_minutes,timezone from public.settings where id
 ), pro as (
  select p.id,p.areas[1] as area from public.provider_profiles p
  where p.id=p_provider and p.verification='Verified' and private.account_active(p.id) and cardinality(p.areas)>0
 ), svc as (
  select s.id,s.duration_minutes from public.services s join public.provider_services ps on ps.service_id=s.id
  where ps.provider_id=p_provider and s.active and (p_service is null or s.id=p_service)
  order by (s.id=p_service) desc nulls last,s.price_minor,s.name limit 1
 ), win as (
  select to_timestamp(ceil(extract(epoch from now()+make_interval(mins=>cfg.min_notice_minutes))/1800)*1800) as first_start,
   now()+make_interval(days=>least(greatest(coalesce(p_days,7),1),14)) as last_start
  from cfg
 ), candidates as (
  select distinct g as starts_at
  from public.availability a cross join win cross join svc
  cross join lateral generate_series(
   greatest(to_timestamp(ceil(extract(epoch from a.starts_at)/1800)*1800),win.first_start),
   least(a.ends_at-make_interval(mins=>svc.duration_minutes),win.last_start),
   interval '30 minutes') g
  where a.provider_id=p_provider and a.ends_at>win.first_start and a.starts_at<win.last_start
 ), free as (
  select c.starts_at,
   row_number() over(partition by (c.starts_at at time zone cfg.timezone)::date order by c.starts_at) as n
  from candidates c cross join pro cross join svc cross join cfg
  where private.eligible(pro.id,svc.id,pro.area,c.starts_at,c.starts_at+make_interval(mins=>svc.duration_minutes),
   c.starts_at+make_interval(mins=>svc.duration_minutes+cfg.travel_buffer_minutes))
 )
 -- At most eight starts a day, so the picker shows several days instead of one long day.
 select starts_at from free where n<=8 order by starts_at limit 40;
$$;

revoke all on function public.provider_profile(uuid),public.provider_reviews(uuid,integer),public.provider_open_times(uuid,uuid,integer) from public;
grant execute on function public.provider_profile(uuid),public.provider_reviews(uuid,integer),public.provider_open_times(uuid,uuid,integer) to anon,authenticated;
