# CareAtHome

Home nursing and physiotherapy, booked in a few taps. Patients and families in Pakistan book verified nurses and
physiotherapists for visits at home; professionals manage their visits and notes; the care team verifies
professionals, watches safety and runs the service.

**Status (December 2026):** feature-complete and preparing for its first public launch. The app runs on Vercel
and Neon PostgreSQL and installs as an app on Android phones (Play Store release planned). Until launch day it shows
demonstration data; the switch to live mode and the launch steps are in the
[launch checklist](docs/LAUNCH_CHECKLIST.md).

## What it does

- **Patients and families:** book a single visit or a weekly care course, choose a professional or post an
  open request, follow the professional on a map on the way, chat, pay the professional directly by
  Easypaisa, JazzCash, bank or cash, see care notes, progress and reports, invite family to follow, send an SOS.
- **Professionals:** apply with documents, set availability, accept or offer a price, start and finish visits,
  write care notes, add supplies used, track earnings and pay the platform's commission.
- **Care team (administrators):** verify professionals, assign visits, check commission payments, handle
  concerns, support, privacy requests and reviews, set prices, commission, the brand and which features are on.
- **Security and privacy:** email codes, authenticator and fingerprint or face sign-in, row-level database
  rules for every role, audit log, download-my-data and account deletion, abuse limits.

## Technology

Next.js 16, React 19 and TypeScript; Neon PostgreSQL with role-restricted SQL functions (`database/migrations`);
Better Auth; Neon object storage for documents; Vercel (Singapore region, daily cron); web push; Android app
from `mobile/android`.

## Running and checking

- Set up: [local runbook](docs/LOCAL_RUNBOOK.md) and [maintenance guide](docs/MAINTENANCE.md).
- Checks: `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`; browser tests with `npm run test:e2e`
  (see the runbook). Results are recorded in [test results](docs/TEST_RESULTS.md).
- After every merge that adds a migration: `npm run db:migrate` with `.env.neon` (Vercel does not run migrations).

## Running the live service

- [Launch checklist](docs/LAUNCH_CHECKLIST.md): the steps from demonstration to real users.
- [Backups and restore drills](docs/BACKUP.md) and [error alerts and uptime](docs/MONITORING.md).
- [Brand and feature settings](docs/BRAND_SETTINGS.md), [payments in Pakistan](docs/PAKISTAN_PAYMENTS.md),
  [Android app and Google Play](docs/PLAY_STORE.md), [production roadmap](docs/PRODUCTION_ROADMAP.md).
- Security: [standards](docs/SECURITY_STANDARDS.md), [review log](docs/SECURITY_REVIEW.md),
  [account security](docs/ACCOUNT_SECURITY.md), [privacy data inventory](docs/PRIVACY_DATA_INVENTORY.md).

## For the final-year project review

- [Progress](docs/PROGRESS.md), [requirement matrix](docs/REQUIREMENTS_MATRIX.md),
  [SRS decisions and items for approval](docs/SRS_DECISIONS.md), [client decisions](docs/CLIENT_DECISIONS.md),
  [architecture](docs/ARCHITECTURE.md), [data model](docs/DATA_MODEL.md), [design system](docs/DESIGN_SYSTEM.md),
  [review guide](docs/REVIEW_GUIDE.md).

Demonstration accounts (`patient@careathome.test`, `provider@careathome.test`, `admin@careathome.test`) exist
only until launch day and have their own passwords in the ignored `.env.demo`. Never put real patient data,
secrets or payment details in this repository.
