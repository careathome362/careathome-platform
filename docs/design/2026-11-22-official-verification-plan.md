# Official Verification Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A per-document verification checklist (CNIC, police certificate, PNMC / degree + AHPC) with item-by-item review, registration checks, an approval gate, expiry reminders and a patient-facing badge.

**Architecture:** Migration `026_official_verification.sql` types the existing credentials, adds a private registration table and review/checklist functions, and moves eligibility and approval onto `private.documents_complete`; a daily Vercel Cron route runs `private.verification_reminders()` through the restricted authentication role; screens extend the profile, the administrator review and search.

**Tech Stack:** PostgreSQL (PGlite in tests), Next.js 16 route handlers and server actions, TypeScript, Vitest, Vercel Cron.

**Spec:** `docs/design/2026-11-22-official-verification.md`

## Global Constraints
- Branch `feat/official-verification` on top of `feat/visit-safety` (migrations 018 – 025).
- Kinds exactly: `cnic_front`, `cnic_back`, `police_certificate`, `pnmc_licence`, `degree`, `ahpc_certificate`, `other`. Required — nurse: CNIC front, CNIC back, police certificate, PNMC licence; physiotherapist: CNIC front, CNIC back, police certificate, degree, AHPC certificate. Councils: nurse `PNMC`, physiotherapist `AHPC`.
- Review statuses: `Waiting`, `Accepted`, `Needs new copy`. Checklist statuses: `Missing`, `Waiting for review`, `Accepted`, `Needs a new copy`, `Expiring soon` (≤ 30 days), `Expired`.
- Date rules: PNMC licence expiry required; CNIC expiry required unless lifetime (null); police issued within the last 12 months, expires 12 months after issue; degree no expiry; AHPC and other optional expiry.
- A required item counts when any copy of that kind is `Accepted` and `expires_on` is null or ≥ the date in question (renewals never interrupt). Both registration ticks are also required.
- Errors exactly: `Choose the document type`, `Enter the expiry date printed on the document`, `A police certificate must be issued within the last 12 months`, `Enter a 13-digit CNIC number`, `Enter your council registration number`, `A note is required when asking for a new copy`, `Complete profile, service, accepted documents and registration checks required`, `Invalid credential`, `Not permitted`.
- Notifications: professional `Please upload a new copy of your <item>: <reason>`; `Your <item> expires on <d Mon yyyy>. Upload a new one to keep receiving new visits.`; `Your <item> has expired. Upload a new one to receive new visits again.`; administrators `<name>'s <item> has expired`, `<name> changed their <CNIC number|registration number>; check it again`; migration notice `New verification checklist: upload your CNIC, police certificate and licence documents to keep receiving new visits`.
- Audit actions: `registration_viewed`, `document_reviewed`, `registration_checked`, `document_submitted`.
- PNMC link `https://online.pnmc.gov.pk/`; no AHPC link until the owner confirms one.

## Review Focus
1. A renewal waiting for review does not interrupt eligibility while the old accepted copy is valid (Task 1 test).
2. A patient or another professional cannot read CNIC or registration numbers in any form (Task 1 test).
3. Changing a checked registration number clears the tick and takes the professional out of new bookings without touching confirmed visits (Task 1 test).
4. A reminder is sent once per stage even when the job runs twice or a day is missed (Task 1 test).
5. The daily route refuses without the right secret and when no secret is configured (Task 2 test).

---

### Task 1: Typed documents, registration, review, eligibility and reminders
**Files:** Create `database/migrations/026_official_verification.sql`, `tests/db/official-verification.test.ts`; Modify `tests/db/harness.ts` (`completeChecklist(db, provider, profession)`; `verifiedProvider` completes it when the typed columns exist).
- [ ] Failing tests → implement → `npx.cmd vitest run tests/db` PASS → commit `feat(db): official verification checklist and expiry reminders`.

### Task 2: Actions, data access, helpers and the daily job
**Files:** Create `src/modules/verification/checklist.ts` (kind labels, required kinds, status tones, `formatCnic`, `maskCnic`, `registerLink`), `src/app/api/cron/daily/route.ts`, `tests/unit/verification-checklist.test.ts`; Modify `action-definitions.ts` (ops `registration`, `review_document`, `check_registration`), `action-errors.ts`, `data-client.ts`, `credential-actions.ts` (kind and dates), `types.ts`, `vercel.json`.
- [ ] Failing tests → implement → `npx.cmd vitest run tests/unit` PASS → commit `feat: verification actions and the daily reminder job`.

### Task 3: Screens
**Files:** Modify `src/components/credential-upload.tsx` (item and date fields), profile screen (registration form, checklist), professionals review screen (registration, ticks, per-item review, PNMC link), dashboard waiting count, `/providers` badge, privacy page; Create `src/components/verification-checklist.tsx`.
- [ ] Implement → typecheck, lint, `npm.cmd test`, build → commit `feat: verification checklist and review screens`.

### Task 4: Seed, browser test and documents
**Files:** Modify `scripts/neon-seed-care.mjs` (synthetic documents, registration and acceptance for the demo professional, idempotent); Create `tests/e2e/verification.spec.ts`; Modify `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`, roadmap, `docs/design/2026-11-22-official-verification.md` (as built).
- [ ] Checks → commit `docs: record official verification progress and evidence`.
