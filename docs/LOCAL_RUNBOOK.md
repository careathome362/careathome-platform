# Local Neon runbook

Docker is not used. The application runs on the laptop; its development database and private object bucket are on Neon.

## Run

- Install Node 22.23.2 and run npm.cmd ci.
- Copy .env.example to ignored .env.local and provide restricted application/authentication credentials, auth secret and branch-scoped storage credentials.
- Keep the migration owner and worker credentials exclusively in ignored .env.neon. Never copy them into the browser or GitHub.
- npm.cmd run dev starts local development at http://127.0.0.1:3000.
- For an optimized local review: npm.cmd run build, then npm.cmd run start.

Synthetic accounts: patient@careathome.test, provider@careathome.test, admin@careathome.test. Each account has its own generated password in ignored .env.demo (`npm.cmd run local:seed-accounts -- --rotate` replaces an older shared password and signs those accounts out). These are demonstration accounts only.

## Database and fixtures

npm.cmd run db:plan validates the configured development target without applying SQL. npm.cmd run db:migrate applies only pending authoritative migrations to the explicitly guarded development database. Do not reset the database.

npm.cmd run local:seed-accounts provisions missing synthetic accounts. npm.cmd run local:seed-care creates care fixtures only when demo visits are absent. Credentials are never printed by provisioning scripts.

## Verification

- npm.cmd run typecheck; npm.cmd run lint; npm.cmd test; npm.cmd run build
- npm.cmd run test:integration; npm.cmd run test:workflows; npm.cmd run test:storage
- With the local server running: npm.cmd run test:auth; npm.cmd run test:recovery
- PowerShell: set $env:PLAYWRIGHT_CHANNEL='chrome', then npm.cmd run test:e2e.

Integration tests retain labelled synthetic records for audit. They are not production migrations or real patient records.

## Development email

npm.cmd run local:notifications processes one reminder batch into the encrypted development inbox. Reserved `.test` account-security emails also stay in that inbox. Production Gmail account-security delivery is configured and real OTP sign-in has been verified. Local email configuration is separate; see [EMAIL_OTP.md](EMAIL_OTP.md). Do not copy Production secrets into tracked files.

## Recovery and retained references

The October 16 drill uses only the disposable recovery branch named recovery-drill-20261016. Its script is deliberately pinned to that target and must not be repointed at the application branch. Encrypted credential backup files live under ignored backups/. Keep the encryption secret separately from any copied backup.

Legacy Supabase/Docker scripts were removed; recover historical references from Git if needed. See TEST_RESULTS.md for the precise recovery evidence and remaining limitations.

The user authorised public synthetic Vercel deployment on October 16. See PROGRESS.md for its actual verification state.

## Local review mode (no Neon)

For reviewing every screen on this computer without a Neon branch. Development only: the app accepts it only with `LOCAL_REVIEW_DATABASE=1`, a loopback database address, outside Vercel and outside production builds (`src/lib/database/config.ts`).

- Run a PostgreSQL 17 server on 127.0.0.1:5433 (a portable copy works; no Docker or admin rights needed), apply every migration to a `careathome` database, give `careathome_app`, `careathome_auth` and `careathome_worker` local login passwords, and keep the URLs, `LOCAL_REVIEW_DATABASE=1` and a fresh `BETTER_AUTH_SECRET` in ignored `.env.review`.
- Seed with `node --conditions=react-server --experimental-strip-types --env-file=.env.review scripts/neon-demo-accounts.mjs`, then the same for `scripts/neon-seed-care.mjs`. Document files are recorded without bytes (there is no local bucket), so document upload and download do not work in this mode.
- Start `next dev` with `.env.review` loaded and open http://localhost:3000 (`APP_ORIGIN=http://localhost:3000`). Sign-in codes for `.test` accounts are in the encrypted development inbox.

## Google sign-in key (owner, one time)

1. In Google Cloud Console create a project (or use an existing one), configure the OAuth consent screen (app name CareAtHome, support email, logo, privacy-notice link `https://careathome-platform.vercel.app/privacy`; scopes `openid`, `email`, `profile` only).
2. Create an OAuth client of type Web application with authorised redirect URIs `http://localhost:3000/api/auth/callback/google` and `https://careathome-platform.vercel.app/api/auth/callback/google`.
3. Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in ignored `.env.review` / `.env.local` and in Vercel's environment variables. Never commit or paste them. Until both are set, the Google button stays hidden.
