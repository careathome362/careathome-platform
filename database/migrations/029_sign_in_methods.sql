-- Easy, secure sign-in (docs/design/2026-11-24-easy-secure-sign-in.md): passkeys (fingerprint or face)
-- stored for the sign-in service only, and a preference to show initials instead of a Google photo.

create table public.identity_passkeys (
 "id" uuid default pg_catalog.gen_random_uuid() not null primary key,
 "name" text check("name" is null or length("name")<=100),
 "publicKey" text not null,
 "userId" uuid not null references public.identity_users("id") on delete cascade,
 "credentialID" text not null unique,
 "counter" integer not null,
 "deviceType" text not null,
 "backedUp" boolean not null,
 "transports" text,
 "createdAt" timestamptz default current_timestamp,
 "aaguid" text
);
create index identity_passkeys_user on public.identity_passkeys("userId");
alter table public.identity_passkeys enable row level security;
revoke all on public.identity_passkeys from public, anon, authenticated, service_role;
grant select, insert, update, delete on public.identity_passkeys to careathome_auth;
-- The sign-in service reads and writes passkeys for whoever is signing in; RLS keeps every other role out.
create policy identity_passkeys_auth on public.identity_passkeys for all to careathome_auth using (true) with check (true);

alter table public.identity_users add column "photoHidden" boolean not null default false;
