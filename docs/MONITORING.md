# Error alerts and uptime monitoring

Written December 19, 2026. Everything here is free, and none of it wakes the Neon database on a schedule,
so the free compute hours are kept for real use during the test phase.

## What you get

| What | How you hear about it | Uses the database? |
| --- | --- | --- |
| A page, button or action fails on the server | Email to `ALERT_EMAIL` | No |
| A screen fails to load on someone's phone or computer | Email to `ALERT_EMAIL` | No |
| The daily job (reminders, queued emails) fails | Email to `ALERT_EMAIL` | Only the job itself, as before |
| The site is down | GitHub emails you when the hourly check fails | No |
| The database is down (optional) | GitHub email + `ALERT_EMAIL` | Yes, once an hour, so off by default |

Alert emails say only what failed, when, and an error code ("digest"). They never contain names, addresses,
care notes or anything a person typed. Each server sends at most one alert every 15 minutes and 12 a day, and
the next email says how many were held back, so a bad hour cannot flood your inbox.

## Switch on error alerts (2 minutes)

1. Vercel → the project → **Settings → Environment Variables** → add `ALERT_EMAIL` = the address that should
   get alerts (for example the support Gmail). Environment: Production.
2. Email sending must already work (`EMAIL_DELIVERY=gmail` or `resend`, as for sign-in codes).
3. **Deployments → Redeploy** the latest production deployment.

To test it, run this once from Git Bash (it pretends a screen failed; nothing else happens):
`curl -X POST https://<your address>/api/client-error -d '{"area":"site","digest":"test"}'`. An email should
arrive within a minute. Turning it off: delete `ALERT_EMAIL` and redeploy.

## Switch on the uptime check (2 minutes)

GitHub → the repository → **Settings → Secrets and variables → Actions → Variables**:

1. `SERVICE_ORIGIN` = the public address, for example `https://careathome-platform-rouge.vercel.app`
   (later your own domain).
2. `OPERATIONS_MONITORING_ENABLED` = `true`.
3. Open **Actions → Service monitoring → Run workflow** once and check that it turns green.

It checks `/api/health` every hour. That page does not use the database. When a run fails, GitHub emails the
account that last changed the workflow (check GitHub → Settings → Notifications → Actions is on).

Optional, costs Neon compute: also set the variable `CHECK_DATABASE` = `true` and the secret `OPS_HEALTH_TOKEN`
(the same value as in Vercel). The check then wakes the database once an hour (about 24 × 5 minutes a day).
Leave it off during the free test phase; turn it on after moving to your own server.

Optional, faster: a free [UptimeRobot](https://uptimerobot.com) account can watch
`https://<your address>/api/health` every 5 minutes and email you. It also never touches the database. Their free
plan is described as for personal projects, so read their terms before relying on it once the business earns.

Note: GitHub pauses scheduled workflows in a repository with no activity for 60 days. Any push restarts them.

## When an alert comes in

1. Vercel → the project → **Logs**. Search for the digest from the email. The log line says which kind of route
   failed (page, action, API).
2. If many people are affected: put a short notice on the site from **Brand and features → Site notice**.
3. If the database is down: check the Neon console (status, compute hours used this month).
4. If the daily job failed: Vercel → **Settings → Cron Jobs → Run** once the cause is fixed.
5. Write what happened and what you did in `docs/TEST_RESULTS.md` (or your incident notes).

## How it works (for developers)

- `src/lib/ops-alert.ts` sends the email directly through Gmail or Resend, without the database, so it still works
  when the database is the problem. Throttling is per server instance.
- `src/instrumentation.ts` (`onRequestError`) alerts on server failures; `src/app/api/client-error/route.ts`
  receives reports from the error screens (`error.tsx`, `dashboard/error.tsx`, `global-error.tsx`), accepting only
  an area name and the digest; the daily cron and `/api/health/ready` alert on failure.
- `scripts/check-service.mjs` is the uptime check used by `.github/workflows/operations.yml`.
