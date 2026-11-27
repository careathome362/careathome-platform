-- Each person's language (roadmap 1.4). The app shows administrators English whatever is saved here.
alter table public.profiles add column language text not null default 'en' check(language in ('en','ur'));

create function public.set_language(p_language text) returns void language plpgsql security definer set search_path='' as $$
begin
 if not private.active_user() then raise exception 'Not permitted'; end if;
 if p_language is null or p_language not in ('en','ur') then raise exception 'Choose English or Urdu'; end if;
 update public.profiles set language=p_language where id=auth.uid();
end; $$;
revoke all on function public.set_language(text) from public;
-- Security-code emails are written in the recipient's language (administrators: English).
grant select(language,role) on public.profiles to careathome_auth;
grant execute on function public.set_language(text) to authenticated;
