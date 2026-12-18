-- Brand and feature settings: the administrator names the service, uploads its logo, sets contact
-- details and a site notice, and switches optional features on or off. Every page reads these on
-- each request, so a change shows everywhere at once. Switched-off features are refused here in the
-- database too, not only hidden in the app.

-- 1. Brand fields and feature switches (all on by default, so nothing changes until an admin acts).
alter table public.settings
 add column app_name text not null default 'CareAtHome' check(length(trim(app_name)) between 2 and 40 and app_name !~ '[<>{}\\]'),
 add column tagline text not null default 'Expert care. The comfort of home.' check(length(tagline) <= 80 and tagline !~ '[<>{}\\]'),
 add column brand_theme text not null default 'emerald' check(brand_theme in ('emerald','ocean','plum','rose','teal','amber','slate')),
 add column support_email text check(support_email is null or (length(support_email) <= 120 and support_email ~* '^[^@\s<>]+@[^@\s<>]+\.[a-z]{2,}$')),
 add column support_phone text check(support_phone is null or support_phone ~ '^\+?[0-9 ()-]{7,20}$'),
 add column organisation_name text check(organisation_name is null or (length(organisation_name) between 2 and 100 and organisation_name !~ '[<>{}\\]')),
 add column organisation_address text check(organisation_address is null or (length(organisation_address) between 5 and 200 and organisation_address !~ '[<>{}\\]')),
 add column site_notice text check(site_notice is null or (length(site_notice) between 3 and 200 and site_notice !~ '[<>{}\\]')),
 add column brand_version integer not null default 1,
 add column feature_family boolean not null default true,
 add column feature_tracking boolean not null default true,
 add column feature_chat boolean not null default true,
 add column feature_open_requests boolean not null default true,
 add column feature_courses boolean not null default true,
 add column feature_supplies boolean not null default true,
 add column feature_wellbeing boolean not null default true,
 add column feature_reviews boolean not null default true,
 add column signup_patients boolean not null default true,
 add column signup_professionals boolean not null default true;

-- 2. The uploaded logo: one PNG the server made (512 px square), or none for the built-in mark.
create table private.brand_logo (
 id boolean primary key default true check(id),
 image bytea not null check(octet_length(image) <= 600000),
 updated_at timestamptz not null default now(),
 updated_by uuid references public.profiles(id) on delete set null
);
alter table private.brand_logo enable row level security;
revoke all on private.brand_logo from public, anon, authenticated;

-- 3. What every page needs, for signed-in and signed-out visitors alike.
create function public.brand() returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object(
  'name', s.app_name, 'tagline', s.tagline, 'theme', s.brand_theme,
  'supportEmail', s.support_email, 'supportPhone', s.support_phone,
  'organisationName', s.organisation_name, 'organisationAddress', s.organisation_address,
  'notice', s.site_notice, 'version', s.brand_version,
  'hasLogo', exists(select 1 from private.brand_logo),
  'features', jsonb_build_object(
   'family', s.feature_family, 'tracking', s.feature_tracking, 'chat', s.feature_chat,
   'openRequests', s.feature_open_requests, 'courses', s.feature_courses, 'supplies', s.feature_supplies,
   'wellbeing', s.feature_wellbeing, 'reviews', s.feature_reviews,
   'signupPatients', s.signup_patients, 'signupProfessionals', s.signup_professionals))
 from public.settings s where s.id;
$$;

-- Base64 PNG, or null for the built-in mark.
create function public.brand_logo() returns text language sql stable security definer set search_path='' as $$
 select translate(encode(image,'base64'),E'\n','') from private.brand_logo where id;
$$;

create function public.save_brand(p_name text,p_tagline text,p_theme text,p_support_email text,p_support_phone text,
 p_organisation_name text,p_organisation_address text,p_notice text) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 update public.settings set app_name=trim(p_name), tagline=trim(coalesce(p_tagline,'')), brand_theme=p_theme,
  support_email=nullif(lower(trim(coalesce(p_support_email,''))),''), support_phone=nullif(trim(coalesce(p_support_phone,'')),''),
  organisation_name=nullif(trim(coalesce(p_organisation_name,'')),''), organisation_address=nullif(trim(coalesce(p_organisation_address,'')),''),
  site_notice=nullif(trim(coalesce(p_notice,'')),''), brand_version=brand_version+1
 where id;
 perform private.audit('brand_saved',null);
end; $$;

create function public.save_features(p_family boolean,p_tracking boolean,p_chat boolean,p_open_requests boolean,
 p_courses boolean,p_supplies boolean,p_wellbeing boolean,p_reviews boolean,p_signup_patients boolean,p_signup_professionals boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 update public.settings set feature_family=p_family, feature_tracking=p_tracking, feature_chat=p_chat,
  feature_open_requests=p_open_requests, feature_courses=p_courses, feature_supplies=p_supplies,
  feature_wellbeing=p_wellbeing, feature_reviews=p_reviews, signup_patients=p_signup_patients,
  signup_professionals=p_signup_professionals, brand_version=brand_version+1
 where id;
 perform private.audit('features_saved',null);
end; $$;

create function public.set_brand_logo(p_image text) returns void language plpgsql security definer set search_path='' as $$
declare bytes bytea;
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 bytes := decode(p_image,'base64');
 -- Only the server's own PNG output is accepted.
 if substring(bytes from 1 for 8)<>'\x89504e470d0a1a0a'::bytea then raise exception 'Choose a PNG, JPEG, WebP or SVG logo'; end if;
 insert into private.brand_logo(id,image,updated_by) values(true,bytes,auth.uid())
 on conflict(id) do update set image=excluded.image, updated_at=now(), updated_by=excluded.updated_by;
 update public.settings set brand_version=brand_version+1 where id;
 perform private.audit('brand_logo_saved',null);
end; $$;

create function public.clear_brand_logo() returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.admin_allowed() then raise exception 'Not permitted'; end if;
 delete from private.brand_logo where id;
 update public.settings set brand_version=brand_version+1 where id;
 perform private.audit('brand_logo_removed',null);
end; $$;

revoke all on function public.brand(),public.brand_logo(),public.save_brand(text,text,text,text,text,text,text,text),
 public.save_features(boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean),
 public.set_brand_logo(text),public.clear_brand_logo() from public;
grant execute on function public.brand(),public.brand_logo() to anon,authenticated;
grant execute on function public.save_brand(text,text,text,text,text,text,text,text),
 public.save_features(boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean,boolean),
 public.set_brand_logo(text),public.clear_brand_logo() to authenticated;

-- 4. Switched-off features are refused for new records. What already exists stays readable, and
-- visits already under way finish normally (positions update, offers already made can be chosen).
-- Seeds and background jobs (no signed-in user) are not affected.
create function private.enforce_feature() returns trigger language plpgsql security definer set search_path='' as $$
declare allowed boolean;
begin
 if (select auth.uid()) is null then return new; end if;
 select coalesce((to_jsonb(s)->>('feature_'||tg_argv[0]))::boolean,true) into allowed from public.settings s where s.id;
 if not allowed then raise exception 'Feature off: %', tg_argv[0]; end if;
 return new;
end; $$;

create trigger feature_family before insert on private.family_links for each row execute function private.enforce_feature('family');
create trigger feature_tracking before insert on private.visit_trips for each row execute function private.enforce_feature('tracking');
create trigger feature_chat before insert on public.chat_messages for each row execute function private.enforce_feature('chat');
create trigger feature_courses before insert on public.care_courses for each row execute function private.enforce_feature('courses');
create trigger feature_supplies before insert on private.visit_supplies for each row execute function private.enforce_feature('supplies');
create trigger feature_wellbeing before insert on private.wellbeing_checkins for each row execute function private.enforce_feature('wellbeing');
create trigger feature_reviews before insert on public.reviews for each row execute function private.enforce_feature('reviews');
create trigger feature_open_offers before insert on public.booking_offers for each row execute function private.enforce_feature('open_requests');

-- An open request is a booking with an open window; posting or reposting one is refused when off.
create function private.enforce_open_requests() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if (select auth.uid()) is null or new.open_until is null then return new; end if;
 if tg_op='UPDATE' and old.open_until is not null and new.open_until<=old.open_until then return new; end if;
 if not (select feature_open_requests from public.settings where id) then raise exception 'Feature off: open_requests'; end if;
 return new;
end; $$;
create trigger feature_open_requests before insert or update of open_until on public.bookings
 for each row execute function private.enforce_open_requests();

-- New accounts: the administrator can pause sign-ups for patients or for professionals.
create function private.enforce_signup() returns trigger language plpgsql security definer set search_path='' as $$
declare s public.settings;
begin
 select * into s from public.settings where id;
 if new."accountType"='provider' and not s.signup_professionals then raise exception 'Feature off: signup_professionals'; end if;
 if coalesce(new."accountType",'patient')<>'provider' and not s.signup_patients then raise exception 'Feature off: signup_patients'; end if;
 return new;
end; $$;
create trigger enforce_signup before insert on public.identity_users for each row execute function private.enforce_signup();
