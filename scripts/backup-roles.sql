-- Roles the app's tables and policies refer to. A fresh PostgreSQL (the restore check) needs them
-- before a restore; they get no login and no password.
do $$
declare r text;
begin
  foreach r in array array['anon', 'authenticated', 'service_role', 'careathome_app', 'careathome_auth', 'careathome_worker'] loop
    if not exists (select 1 from pg_roles where rolname = r) then
      execute format('create role %I nologin', r);
    end if;
  end loop;
end $$;
