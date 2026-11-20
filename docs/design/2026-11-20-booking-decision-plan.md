# Booking Decision Workflow Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A patient's chosen professional accepts or declines each request before it becomes Confirmed, with the administrator offering declined or unanswered visits to someone else.

**Architecture:** Extend the existing booking state machine in one additive migration (`019_booking_decisions.sql`): attach the professional at request time, add accept/decline/choose functions, turn assignment into an offer, and hide un-accepted requests from professionals except through a safe read function. Screens relabel stored statuses with SRS wording. Database behaviour is proven by new PGlite tests that run in `npm test`.

**Tech Stack:** PostgreSQL (Neon; PGlite 0.5.15 for tests), Next.js 16 App Router server actions, React 19, TypeScript strict, Zod 4, Vitest 5, Playwright.

**Spec:** `docs/design/2026-11-20-booking-decision.md`

## Global Constraints

- Branch `feat/booking-decisions` (based on `feat/admin-limit-demo-accounts`, which adds migration 018). New migration is `database/migrations/019_booking_decisions.sql`.
- The seven stored booking statuses are unchanged. Only `accept_booking` may set `Confirmed`.
- Respond-by rule: `least(now() + window hours, starts_at − lead hours)`; refused unless at least `now() + 1 hour`. Defaults: window 24 (range 1 – 72), lead 12 (range 1 – 48). Owner confirmed the resulting 13-hour minimum notice.
- A professional reads a booking row, its history and its address only when `accepted_at is not null`.
- Older calls keep working: `request_booking` without `p_provider`; `save_settings` with its original six arguments; `prefer_provider`; `queue_booking`.
- Every new or replaced SQL function: `security definer set search_path=''`, `revoke ... from public`, `grant execute ... to authenticated` (worker functions also `careathome_worker`).
- Dependencies are pinned exactly (no `^`): `@electric-sql/pglite` `0.5.15` as a devDependency.
- Windows commands use `npm.cmd` / `npx.cmd`. Required checks before handover: `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test`, `npm.cmd run build`.
- Synthetic data only. Record test results in `docs/TEST_RESULTS.md` only after they actually run.
- Exact copy:
  - Status labels: Requested with professional → `Pending`; Requested without → `Pending review`; Pending Assignment → `Finding a professional`; Reassignment Required → `Finding a new professional`; others unchanged.
  - Decline reasons: `Not available at this time`, `Outside my area`, `Service not suitable`, `Other` (note required for Other).
  - Database errors (also added to the app's allowed-message lists): `Professional unavailable`, `Visit too soon for a decision`, `Request is no longer open`, `You are no longer available for this visit`, `This professional already declined this visit`, `Reason is required`, plus the existing `Provider is ineligible or unavailable for this visit` and `Booking must be in an assignment queue with a future time and reason`.

## Review Focus

1. A professional opens a notification for a request that was since cancelled, declined or expired: the visit page says "This request is no longer open" instead of a 404. (Task 3 DB test, Task 9 page branch, Task 10 browser test.)
2. One professional has two pending requests for overlapping times and accepts both: the second accept fails with `You are no longer available for this visit` and nothing is double-booked. (Task 3.)
3. A patient reschedules an open request to a time the professional is not free: it moves to the admin queue and leaves the professional's list. (Task 4.)
4. An administrator offers a visit that starts in five hours: refused with `Visit too soon for a decision`, shown to the admin as that message. (Task 4, Task 7.)
5. Existing confirmed and completed visits stay visible to their professional after the migration. (Task 2 backfill test.)

---

### Task 1: Database test harness on PGlite

**Files:**
- Modify: `package.json` (devDependency), `package-lock.json`, `vitest.config.ts`
- Create: `tests/db/harness.ts`, `tests/db/foundation.test.ts`

**Interfaces:**
- Produces (in `tests/db/harness.ts`):
  - `freshDatabase(options?: { through?: string }): Promise<PGlite>` — new in-memory database with `pgcrypto` and `btree_gist`, `search_path=public,extensions`, `database/migrations/NNN_name.sql` files applied in order (only names `<= through` when given).
  - `applyMigrations(db: PGlite, options: { after: string }): Promise<void>` — applies the remaining files after the named one.
  - `asUser<T>(db: PGlite, userId: string | null, run: (tx: Transaction) => Promise<T>): Promise<T>` — transaction with `set local role authenticated` (or `anon` for null) and `request.jwt.claims` `{"sub": userId, "aal": "aal1"}`.
  - `createAccount(db, role: "patient" | "provider" | "admin", name: string): Promise<string>` — inserts `identity_users`, relies on the sign-up trigger, promotes admins as owner.
  - `verifiedProvider(db, opts: { name: string; area: string; serviceId: string; availableFrom: Date; availableTo: Date }): Promise<string>` — completes profile, links service, reviewed credential, availability window, `verification='Verified'` (owner writes).
  - `seedService(db): Promise<string>` — one active nurse service, 60 minutes, `PKR` 350000.
  - `hoursFromNow(h: number): Date`.

- [ ] **Step 1:** Install `@electric-sql/pglite@0.5.15` with `npm.cmd install -D -E @electric-sql/pglite@0.5.15`. Expected: package.json shows `"@electric-sql/pglite": "0.5.15"`.
- [ ] **Step 2:** Set `vitest.config.ts` include to `["tests/unit/**/*.test.ts", "tests/db/**/*.test.ts"]` and `testTimeout: 60000`.
- [ ] **Step 3: Write the failing test** `tests/db/foundation.test.ts`:
  - `applies every migration` — `to_regclass('public.bookings')` is not null and `select private.admin_limit()` returns `3` (proves 018 ran).
  - `a patient request starts as Requested today` — as patient, `request_booking(service, hoursFromNow(48), 'Synthetic address 1', 'Peshawar', uuid)` returns an id whose status is `Requested`. (This test is updated in Task 2 when no-professional requests change.)
- [ ] **Step 4:** Run `npx.cmd vitest run tests/db/foundation.test.ts`. Expected: FAIL (harness missing).
- [ ] **Step 5:** Implement `tests/db/harness.ts` with the interfaces above.
- [ ] **Step 6:** Run the same command. Expected: PASS. Then `npm.cmd test`: all unit and db tests pass.
- [ ] **Step 7:** Commit `test: run database migrations and rules on in-memory Postgres`.

### Task 2: Schema, backfill and requests with a chosen professional

**Files:**
- Create: `database/migrations/019_booking_decisions.sql`
- Create: `tests/db/booking-requests.test.ts`; Modify: `tests/db/foundation.test.ts`

**Interfaces:**
- Produces (SQL):
  - Columns `bookings.respond_by timestamptz`, `bookings.accepted_at timestamptz`; constraint `bookings_confirmed_needs_acceptance check(status not in ('Confirmed','In Progress','Completed') or accepted_at is not null)`.
  - Table `public.booking_declines(id uuid pk default gen_random_uuid(), booking_id uuid not null references bookings, provider_id uuid not null references provider_profiles, reason text not null check(length between 3 and 500), created_at timestamptz not null default now(), unique(booking_id, provider_id))`, RLS on; select policy for the booking's patient and administrators only.
  - Columns `settings.decision_window_hours integer not null default 24 check(between 1 and 72)`, `settings.decision_lead_hours integer not null default 12 check(between 1 and 48)`.
  - `private.decision_deadline(p_start timestamptz) returns timestamptz` — the respond-by rule; raises `Visit too soon for a decision`.
  - `public.request_booking(p_service uuid, p_start timestamptz, p_address text, p_area text, p_request_key uuid, p_provider uuid default null) returns uuid` (old 5-argument version dropped). With `p_provider`: `private.eligible(...)` must pass else `Professional unavailable`; inserts `provider_id`, status `Requested`, `respond_by`; history reason `Patient chose a professional`, `new_provider` set. Without: status `Pending Assignment`, history reason `Patient asked the care team to choose`.
- Backfill: every booking with `provider_id` gets `accepted_at = coalesce(first Confirmed history time, now())` before the constraint is added.

- [ ] **Step 1: Write the failing tests** in `booking-requests.test.ts`:
  - `request with an eligible professional is Pending for them` — status `Requested`, `provider_id` = professional, `respond_by` within one minute of `least(now()+24h, start−12h)`.
  - `request without a professional goes straight to the care team queue` — status `Pending Assignment`, `provider_id` null, `respond_by` null.
  - `ineligible professional is refused` — wrong area → error `Professional unavailable`, no booking row.
  - `visit inside the notice period is refused` — start `hoursFromNow(10)` with a professional → `Visit too soon for a decision`.
  - `idempotent retry returns the same booking` — same `p_request_key` twice → same id, one row.
  - `older five-argument call still works` — call with named args, no `p_provider` → `Pending Assignment`.
  - `existing confirmed visits keep their professional's access` — build the state with migrations up to 018, insert a Confirmed booking with history, apply 019; `accepted_at` not null and the professional can select the row as themselves (asserted after Task 3's policy lands; mark `it.todo` until then, then enable in Task 3).
  - `Confirmed without acceptance is impossible` — owner `update bookings set status='Confirmed', accepted_at=null` on a provider-assigned row fails on `bookings_confirmed_needs_acceptance`.
  - Update `foundation.test.ts` second test to expect `Pending Assignment`.
- [ ] **Step 2:** Run `npx.cmd vitest run tests/db`. Expected: new tests FAIL (columns and function missing).
- [ ] **Step 3:** Write the schema, backfill, `private.decision_deadline` and `request_booking` in `019_booking_decisions.sql`. Grant `request_booking(uuid,timestamptz,text,text,uuid,uuid)` to authenticated.
- [ ] **Step 4:** Run `npx.cmd vitest run tests/db`. Expected: PASS (todo excepted).
- [ ] **Step 5:** Commit `feat(db): attach the chosen professional and respond-by deadline to requests`.

### Task 3: Accept, decline and the professional's view

**Files:**
- Modify: `database/migrations/019_booking_decisions.sql`
- Create: `tests/db/booking-decisions.test.ts`

**Interfaces:**
- Produces (SQL):
  - `public.accept_booking(p_booking uuid) returns void` — caller is active verified professional and `provider_id`; status `Requested`, `accepted_at` null, `respond_by > now()`, else `Request is no longer open`; recheck `private.eligible(..., p_except => id)` else `You are no longer available for this visit`; sets `Confirmed`, `accepted_at=now()`, `busy_until = ends_at + travel buffer`, `respond_by=null`; history reason `Professional accepted`. Catches `exclusion_violation` and raises `You are no longer available for this visit`.
  - `public.decline_booking(p_booking uuid, p_reason text) returns void` — same ownership and openness checks; reason 3 – 500 else `Reason is required`; inserts `booking_declines`; sets `Pending Assignment`, `provider_id=null`, `respond_by=null`; history `old_provider` = professional, reason `Declined: <reason>`.
  - Replace policy `booking_access`: professional branch becomes `provider_id=auth.uid() and accepted_at is not null`.
  - `public.provider_requests(p_booking uuid default null) returns table(id uuid, service_name text, duration_minutes integer, price_minor integer, currency text, starts_at timestamptz, ends_at timestamptz, area text, patient_label text, respond_by timestamptz)` — caller's rows with status `Requested`, `accepted_at` null, `respond_by > now()`; `patient_label` = first word of the name plus the second word's initial and a full stop (`Ayesha K.`).

- [ ] **Step 1: Write the failing tests:**
  - `professional sees an open request only through provider_requests` — as professional, `select from bookings where id=…` returns 0 rows; `provider_requests()` returns 1 row with `area`, `patient_label` `Ayesha K.`, and no address column.
  - `accept confirms and reveals the visit` — after `accept_booking`, status `Confirmed`, `accepted_at` set, professional can now select the row and its history.
  - `decline records the reason and returns the visit to the queue` — status `Pending Assignment`, `provider_id` null, one `booking_declines` row, history reason starts `Declined:`.
  - `decline needs a reason` — `'  '` → `Reason is required`.
  - `another professional cannot accept or decline` → `Request is no longer open`.
  - `accept after the deadline is refused` — owner sets `respond_by = now() - interval '1 minute'` → `Request is no longer open`.
  - `second overlapping accept is refused` (Review Focus 2) — two patients request the same professional for overlapping times; first accept succeeds, second → `You are no longer available for this visit`; only one Confirmed row.
  - `cancelled request disappears from the professional's list` (Review Focus 1) — patient cancels; `provider_requests(id)` returns 0 rows.
  - Enable the Task 2 backfill access test.
- [ ] **Step 2:** Run `npx.cmd vitest run tests/db/booking-decisions.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the three functions and the policy; grant to authenticated.
- [ ] **Step 4:** Run `npx.cmd vitest run tests/db`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): professionals accept or decline requests before confirmation`.

### Task 4: Offers, patient re-choice, reschedule, expiry, release and settings

**Files:**
- Modify: `database/migrations/019_booking_decisions.sql`
- Create: `tests/db/booking-offers.test.ts`

**Interfaces:**
- Produces (SQL):
  - `public.assign_booking(p_booking uuid, p_provider uuid, p_reason text)` (same signature, replaced) — admin only; allowed from `Pending Assignment`, `Reassignment Required`, or `Requested` with `respond_by < now()`; future start and reason 3 – 500 else the existing queue message; professional in `booking_declines` for this booking → `This professional already declined this visit`; eligibility else `Provider is ineligible or unavailable for this visit`; sets `provider_id`, `Requested`, `respond_by` (via `private.decision_deadline`), `accepted_at=null`; history reason = `p_reason`. Never sets Confirmed.
  - `public.choose_provider(p_booking uuid, p_provider uuid) returns void` — booking's patient; allowed from `Pending Assignment`, `Reassignment Required`, or overdue `Requested`, else `Request is no longer open`; same decline and eligibility checks (eligibility message `Professional unavailable`); history reason `Patient chose another professional`.
  - `public.reschedule_booking` (replaced, same signature) — for `Requested` with a professional and no acceptance: if eligible at the new time, update times and recompute `respond_by`; otherwise update times, set `Pending Assignment`, clear `provider_id` and `respond_by`, history reason `Rescheduled; professional not available at the new time`. Confirmed behaviour unchanged.
  - `public.expire_overdue_requests() returns integer` — admin or worker; moves overdue open requests to `Pending Assignment` (clears `provider_id`, `respond_by`), history reason `No reply by deadline`, `old_provider` kept; returns count.
  - `private.release_provider` (replaced) — also moves the professional's open requests to `Pending Assignment` with the given reason.
  - `public.save_settings(p_timezone text, p_currency text, p_buffer integer, p_cutoff integer, p_expiry boolean, p_mfa boolean, p_window integer default null, p_lead integer default null)` — old version dropped; null keeps the current value; ranges per Global Constraints.

- [ ] **Step 1: Write the failing tests:**
  - `admin offer waits for acceptance` — from the queue, `assign_booking` → status `Requested`, `accepted_at` null, `respond_by` set; then `accept_booking` → `Confirmed`.
  - `admin cannot offer to someone who declined` → `This professional already declined this visit`.
  - `admin can re-offer an unanswered request` — overdue `Requested` → offer to a second professional succeeds.
  - `late offer is refused` (Review Focus 4) — start `hoursFromNow(5)` → `Visit too soon for a decision`.
  - `patient chooses another professional after a decline` — `choose_provider` → `Requested` with the new professional; choosing the decliner → `This professional already declined this visit`.
  - `reschedule keeps an available professional and moves the deadline` — `respond_by` recomputed.
  - `reschedule to an unavailable time sends the request to the queue` (Review Focus 3) — status `Pending Assignment`, professional's `provider_requests()` empty.
  - `expiry moves overdue requests and reports the count` — returns 1; history reason `No reply by deadline`.
  - `suspending a professional releases their open requests` — `verify_provider(..., 'Suspended', ...)` → their open request is `Pending Assignment`.
  - `settings keep the old six-argument call and validate the new fields` — 6-arg call keeps 24/12; `p_window => 0` fails.
- [ ] **Step 2:** Run `npx.cmd vitest run tests/db/booking-offers.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement the functions; grants (`expire_overdue_requests` also to `careathome_worker`).
- [ ] **Step 4:** Run `npx.cmd vitest run tests/db`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): offers need acceptance; re-choice, reschedule, expiry and settings`.

### Task 5: Specific notifications

**Files:**
- Modify: `database/migrations/019_booking_decisions.sql`
- Create: `tests/db/booking-notifications.test.ts`

**Interfaces:**
- Produces: `private.booking_event()` (replaced trigger function, same trigger) and `private.status_label(p_status public.booking_status, p_has_provider boolean) returns text` (labels per Global Constraints).
- Titles (exact):
  - New open request (new status `Requested`, new professional set): professional `New visit request: respond by <Dy DD Mon, HH12:MI AM in settings timezone>`; patient `Request sent to <public_name>`.
  - Accepted (`Requested` → `Confirmed`): patient `Your visit is confirmed`; professional `Visit confirmed`.
  - Declined (`Requested` → `Pending Assignment`, reason starts `Declined:`): patient `<public_name> couldn't take this visit`.
  - Expired (reason `No reply by deadline`): patient `No reply yet: your care team is finding a professional`; previous professional `A visit request expired without a reply`.
  - Everything else: `Visit update: ` + `private.status_label(...)`.
  - Event keys stay `history:<id>:patient|provider|previous`.

- [ ] **Step 1: Write the failing tests** — one per title row above, asserting the `notifications.title` for the right `user_id`, plus `no duplicate notification for one history row`.
- [ ] **Step 2:** Run `npx.cmd vitest run tests/db/booking-notifications.test.ts`. Expected: FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** Run `npx.cmd vitest run tests/db`. Expected: PASS.
- [ ] **Step 5:** Commit `feat(db): clear notifications for requests, decisions and expiry`.

### Task 6: Status labels and guidance in the app

**Files:**
- Create: `src/modules/bookings/status.ts`, `tests/unit/booking-status.test.ts`
- Modify: `src/modules/bookings/validation.ts:41-80`, `src/components/care-ui.tsx:16-45` (Badge), `tests/unit/validation.test.ts:80-90`, `src/modules/care/types.ts` (Booking gains `respond_by: string | null; accepted_at: string | null`)

**Interfaces:**
- Produces: `bookingStatusLabel(status: string, hasProvider?: boolean): string` (default `true`); `Badge({ status, label }: { status: string; label?: string })` renders `label ?? status`, tone still by `status`.
- Produces (in `src/modules/care/types.ts`): `ProviderRequest = { id: string; service_name: string; duration_minutes: number; price_minor: number; currency: string; starts_at: string; ends_at: string; area: string; patient_label: string; respond_by: string }`.
- Transitions become: Requested → Confirmed, Pending Assignment, Cancelled; Pending Assignment → Requested, Cancelled; Reassignment Required → Requested, Cancelled; others unchanged.
- Guidance copy: Requested `Your request is waiting for the professional to accept. You'll be notified as soon as they respond.`; Pending Assignment `Your care team is finding a professional for this visit. It is not confirmed yet.`; Reassignment Required `Your previous professional can no longer attend. Your care team is finding a replacement; the new professional must accept before the visit is confirmed.`

- [ ] **Step 1: Write the failing tests:** label for each stored status (both `hasProvider` values for Requested); `canTransition("Requested","Confirmed")` true; `canTransition("Pending Assignment","Confirmed")` false; `canTransition("Reassignment Required","Requested")` true. Update the old assertions at `validation.test.ts:86-88` accordingly.
- [ ] **Step 2:** `npx.cmd vitest run tests/unit` → FAIL. **Step 3:** implement. **Step 4:** PASS.
- [ ] **Step 5:** Commit `feat: SRS status names on screen for booking states`.

### Task 7: Server actions and allowed messages

**Files:**
- Modify: `src/modules/care/action-definitions.ts`, `src/modules/care/actions.ts:19-34` (safeError list), `src/lib/database/data-client.ts:41-70` (functions set), `src/modules/accounts/otp.ts:21` (settings fields), `src/modules/bookings/validation.ts` (bookingSchema), `src/modules/bookings/actions.ts:12-60`
- Create: `src/modules/bookings/available.ts`, `tests/unit/booking-actions.test.ts`

**Interfaces:**
- Produces:
  - Action ops: `accept` `{ p_booking: uuid }` → `accept_booking`; `decline` `{ p_booking: uuid, p_reason: text(3) }` → `decline_booking`; `choose` `{ p_booking: uuid, p_provider: uuid }` → `choose_provider`; `settings` adds `p_window: number(1,72)`, `p_lead: number(1,48)`. All with `tab: "bookings"` except settings.
  - `bookingSchema` gains `provider: z.union([z.uuid(), z.literal("")]).default("")`.
  - `requestBooking` passes `p_provider: v.provider || null`, drops the `prefer_provider` call, and maps `Professional unavailable` → `This professional isn't available at that time. Choose another time or professional, or let the care team choose.` and `Visit too soon for a decision` → `This visit is too soon for a professional to respond. Choose a time at least {lead + 1} hours from now.` (lead read from settings).
  - `availableProfessionals(input: { service: string; start: string; area: string }): Promise<{ id: string; public_name: string; experience_years: number; rating: number | null; review_count: number }[]>` — server action; validates input with Zod, converts `start` with `visitInstant`, calls `discover_providers` with `p_service`, `p_area`, `p_start`; returns `[]` on any error.
  - The decline form joins the chosen reason and note into `p_reason` as `<reason>` or `<reason>: <note>`; `Other` without a note is rejected client-side and by `text(3)`.

- [ ] **Step 1: Write the failing tests:** each new definition parses a valid sample and rejects a missing booking id; `settings` rejects `p_window: 0`; `bookingSchema` accepts `provider: ""` and a uuid, rejects `"abc"`; `safeError` (export it) returns each new allowed message unchanged.
- [ ] **Step 2:** `npx.cmd vitest run tests/unit` → FAIL. **Step 3:** implement. **Step 4:** PASS, then `npm.cmd run typecheck`.
- [ ] **Step 5:** Commit `feat: booking decision actions and request with a chosen professional`.

### Task 8: "Who" step in the booking form

**Files:**
- Modify: `src/components/booking-wizard.tsx`, `src/app/dashboard/new/page.tsx`

**Interfaces:**
- Consumes: `availableProfessionals` (Task 7); the form posts `provider`.
- Steps become: 1 Care, 2 When & where, 3 Who, 4 Review. Step 3 loads professionals when entered (and when service, time or area change), shows a radio list (name, experience, rating) with `Let the care team choose` first and selected by default, preselects `preferred` when present in the list, shows a quiet empty state `No one is free at that time. You can still send the request and the care team will help.` The review step names the choice.
- The page's "What happens next" copy becomes: `Your chosen professional accepts or declines. If they can't, your care team helps you find someone else.` and shows the minimum notice from settings (`lead + 1` hours).

- [ ] **Step 1:** Implement the step; keep `hidden` step pattern and keyboard focus behaviour already used in the wizard.
- [ ] **Step 2:** `npm.cmd run typecheck` and `npm.cmd run lint` → exit 0.
- [ ] **Step 3:** Browser check is in Task 10. Commit `feat: patients choose a professional free at their visit time`.

### Task 9: Requests for professionals, offer panel, patient re-choice, settings fields

**Files:**
- Create: `src/components/provider-request-card.tsx`
- Modify: `src/modules/care/screens/bookings.tsx`, `src/app/dashboard/page.tsx`, `src/app/dashboard/bookings/[id]/page.tsx`, `src/modules/care/screens/settings.tsx`, `src/components/care-ui.tsx` (BookingCard uses labels)

**Interfaces:**
- Consumes: `provider_requests` RPC, ops `accept` / `decline` / `choose`, `bookingStatusLabel`.
- `ProviderRequestCard({ request, timezone, back }: { request: ProviderRequest; timezone: string; back: string })` shows service, duration, price, time, area, patient label, respond-by, `Accept visit` button and a `Decline…` disclosure with the four reasons and a note.
- Bookings section (professional): `Requests for you` panel above the list when `provider_requests()` returns rows. Filter chips show labels. Overview (professional): same cards, max three, link to the list.
- Bookings section (admin): a Requested booking whose `respond_by` has passed shows the badge label `No reply` and is counted and listed under the `Finding a professional` chip, so the queue holds unchosen, declined and unanswered requests.
- Visit page:
  - Professional with no readable row: call `provider_requests(id)`; one row → render the card; none → `This request is no longer open.` with a link back (Review Focus 1).
  - Patient, status Requested: `Pending · waiting for <name> to respond` and respond-by time. Status Pending Assignment / Reassignment Required / overdue Requested: `Choose another professional` panel listing `discover_providers` for the visit minus `booking_declines` rows, using op `choose`.
  - Admin: panel title `Offer to a professional`, button `Send offer`, note `The professional must accept before the visit is confirmed.`; list excludes decliners (shown under `Declined by`); available for overdue Requested too.
- Settings (admin): `Response window, hours` (`p_window`) and `Response lead time, hours` (`p_lead`) inputs with current values.

- [ ] **Step 1:** Implement components and page branches.
- [ ] **Step 2:** `npm.cmd run typecheck`, `npm.cmd run lint`, `npm.cmd test` → exit 0.
- [ ] **Step 3:** Commit `feat: request cards, offers and re-choice across workspaces`.

### Task 10: Seed, integration and browser tests for the new flow

**Files:**
- Modify: `scripts/neon-seed-care.mjs` (offer then `accept_booking` as the demo professional before start/complete), `tests/integration/neon-care-workflows.mjs` and `tests/integration/neon-foundation.mjs` (every assign followed by accept where Confirmed is expected; new cases: decline, re-offer, expiry), `tests/e2e/admin.spec.ts:60-80` (button `Send offer`, then professional accepts)
- Create: `tests/e2e/booking-decisions.spec.ts`

**Interfaces:**
- Browser scenarios: patient books with a chosen professional → professional sees `Requests for you`, accepts → patient sees `Confirmed` and the notification `Your visit is confirmed`; professional declines with `Outside my area` → patient sees `<name> couldn't take this visit` and chooses another; professional opens a cancelled request link → `This request is no longer open.`

- [ ] **Step 1:** Update and write the tests (they need a Neon target; they are run in Task 11).
- [ ] **Step 2:** `npm.cmd run typecheck` and `npm.cmd run lint` → exit 0.
- [ ] **Step 3:** Commit `test: seed and end-to-end coverage for booking decisions`.

### Task 11: Development branch target, end-to-end run, docs and release (owner-gated)

**Files:**
- Modify: `database/neon-target.json` (add `"approvedHosts": [<current host>, <owner's dev branch host>]`), `scripts/neon-migrate.mjs` and `tests/integration/neon-fixtures.mjs` (use `assertApprovedTarget`), `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`, `docs/REVIEW_GUIDE.md`
- Create: `scripts/neon-approved-target.mjs`, `tests/unit/neon-target.test.ts`

**Interfaces:**
- `assertApprovedTarget(url: URL, target = readTarget()): void` — passes only for a listed host with path `/careathome`; throws `Refusing to use an unapproved CareAtHome database target.` otherwise.

- [ ] **Step 1:** Test: listed host passes; unlisted host and wrong database path throw. Implement; run `npx.cmd vitest run tests/unit/neon-target.test.ts` → PASS.
- [ ] **Step 2 (owner):** create the Neon branch and local env files from the owner steps; add its host.
- [ ] **Step 3:** On the branch: `npm.cmd run db:migrate`, `npm.cmd run local:seed-accounts -- --rotate`, `npm.cmd run local:seed-care`, `npm.cmd run test:workflows`, `npm.cmd run test:integration`, `npx.cmd playwright test tests/e2e/booking-decisions.spec.ts tests/e2e/admin.spec.ts`. Expected: all pass; record results.
- [ ] **Step 4:** Update docs (FR-020 – FR-024, FR-036, FR-037 status with evidence). Run the four required checks.
- [ ] **Step 5 (owner):** with approval, merge 018 then this branch; apply migrations to the live database and deploy together; verify the live site.
