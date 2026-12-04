# Open requests with price offers Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Patients post a request with a price, eligible professionals accept or counter-offer, the patient picks one and the visit is confirmed instantly; with a cancellation policy, working email delivery, daily reminders and an administrator live board.

**Architecture:** Approach A from the spec: open requests are `bookings` rows in `Requested` with no professional and an `open_until` time, plus a `booking_offers` table; every rule lives in security-definer SQL functions (migrations 031–033); thin server actions and the generic `ActionForm` call them; screens reuse the existing workspace, visit page and smart refresh.

**Tech Stack:** Next.js 16 (`after` from `next/server`), PostgreSQL (PGlite tests, Neon `release-test`), Vitest, Playwright (Chrome).

**Spec:** `docs/design/2026-11-28-open-requests.md`

## Global Constraints
- Branch `feat/open-requests` (on `feat/pre-handover-fixes`). Nothing deploys until the one combined release.
- Money is in minor units (Rs 1 = 100). Band: `ceil(standard × 70% / 10000) × 10000` to `floor(standard × 150% / 10000) × 10000`; steps of 10000 (Rs 100). Rs 3,500 (350000) → 250000 to 520000.
- Defaults (settings, administrator-adjustable): `open_request_minutes` 60, `min_notice_minutes` 120, `open_request_lead_minutes` 60, `price_band_min_percent` 70, `price_band_max_percent` 150, `patient_free_cancel_hours` 6, `late_cancel_fee_percent` 20, `provider_strike_hours` 12, `strike_limit` 3, `strike_window_days` 30, `pause_days` 7. Urgent = visit within 6 hours. Window must leave ≥ 10 minutes or the request is refused.
- Limits: 3 open requests per patient; 1 per patient overlapping the same time; 1 live offer per professional per booking; 30 offer changes per professional per hour; offer note ≤ 200 chars; cancellation note ≤ 300 chars (required for reason `other`).
- Reason codes — patient: `plans_changed`, `found_other_care`, `hospitalised`, `price_or_payment`, `other`; professional: `emergency`, `illness`, `transport`, `unsafe_location`, `schedule_conflict`, `other`.
- Professionals see only service, area, time, duration, prices and patient first name before confirmation. Keep the seven booking states; `accepted_at` on every confirmed visit; RLS/grants are the authority.
- Emails queued before migration 031 are never sent; `.test` addresses only reach `private.development_email`; at most one "new requests near you" email per professional per 15 minutes.
- Patient and professional text in English and Urdu (`src/i18n/messages/en.ts`, `ur.ts`); administrator screens English. Courses unchanged.
- Checks before each commit that touches code: `npm.cmd run typecheck`, `npm.cmd run lint`, the task's tests; full `npm.cmd test` and `npm.cmd run build` at the end.

## Review Focus
1. A patient double-taps "Choose" (or chooses two offers in two tabs) → exactly one confirmation; the second is refused (Task 2 test).
2. A standard price that is not a round number (e.g. 333300) → band still rounds to Rs 100 steps inside 70–150% (Task 4 unit test).
3. A professional is paused or suspended while their offer is live → that offer cannot be chosen (Task 3 test).
4. A request with a female-only preference and no matching professional → stays open with no offers, then shows "No deal yet" and can be handed to the care team (Task 2 test).
5. A cancellation in the last minutes before a visit by a professional → no re-open (< 70 min), `Reassignment Required`, administrators alerted, strike recorded (Task 3 test).

---

### Task 1: Email delivery and daily reminders
**Files:** Create `database/migrations/031_notification_delivery.sql`, `src/modules/notifications/deliver.ts`, `tests/db/notification-delivery.test.ts`, `tests/unit/notification-delivery.test.ts`; modify `src/app/api/cron/daily/route.ts`, `src/modules/care/actions.ts`, `src/modules/bookings/actions.ts`.
**Interfaces (produces):**
- Migration 031: grant `public.enqueue_reminders()`, `public.claim_emails()`, `public.finish_email(uuid,boolean)` to `careathome_auth`; `claim_emails` also returns `language text` (profile language) and `booking_id uuid`; mark every undelivered outbox row `attempts=8, last_error='Skipped: queued before delivery was switched on'`.
- `deliverQueuedEmails(pool: Pool, send: (mail: { to: string; subject: string; text: string; url?: string; lang?: "en" | "ur" }) => Promise<void>, origin: string): Promise<{ sent: number; failed: number }>` — claims a batch, sends each (`url` = `${origin}/dashboard/bookings/${booking_id}` or `/dashboard/notifications`), calls `finish_email(id, ok)`.
- `scheduleEmailDelivery(): void` — `after(() => deliverQueuedEmails(authenticationPool(), sendAccountMail-adapter, APP_ORIGIN))`, errors swallowed and logged without content.
- Daily route runs, in order: `private.verification_reminders()`, `public.enqueue_reminders()`, `private.tidy_open_requests()` (Task 2), then `deliverQueuedEmails`; body `{ reminders, visitReminders, tidied, sent }`.
- [ ] DB test: before 031 an outbox row exists; after 031 it is skipped and `claim_emails()` (as `careathome_auth`) returns no old row; a new notification after 031 is claimed once with `language` and `booking_id`; `finish_email(id,true)` sets `delivered_at`.
- [ ] Unit test: `deliverQueuedEmails` with a fake pool returning two rows sends two mails with the right `url` and calls `finish_email(…, true)` twice; a throwing `send` → `finish_email(…, false)` and `{ failed: 1 }`.
- [ ] Run both; FAIL. Implement; PASS.
- [ ] Call `scheduleEmailDelivery()` after every successful RPC in `runAction` (`src/modules/care/actions.ts`) and in `requestBooking`/`cancelBooking`.
- [ ] Commit `feat(notifications): send queued emails within seconds and daily visit reminders`.

### Task 2: Open requests — posting, offers, choosing, expiry, private requests
**Files:** Create `database/migrations/032_open_requests.sql`, `tests/db/open-requests.test.ts`.
**Interfaces (produces):**
- Columns: `bookings.open_until timestamptz`, `bookings.patient_price_minor integer`, `bookings.standard_price_minor integer`, `bookings.late_cancellation boolean not null default false`; `provider_profiles.paused_until timestamptz`; `booking_history.reason_code text`, `booking_history.late boolean not null default false`; the settings columns from Global Constraints.
- `public.booking_offers(id uuid pk, booking_id uuid, provider_id uuid, price_minor integer, note text, status text check in ('Live','Withdrawn','Chosen','Lost','Expired'), created_at, updated_at)`, unique `(booking_id, provider_id) where status='Live'`; RLS select: own offers (professional), offers on own booking (patient), admin.
- `private.price_band(p_standard integer) returns table(min_minor integer, max_minor integer)`.
- `public.post_open_request(p_service uuid, p_start timestamptz, p_address text, p_area text, p_request_key uuid, p_price integer, p_gender text default null, p_lat double precision default null, p_lng double precision default null) returns uuid` — idempotent on `request_key`; notifies eligible professionals (in-app; email event key bucketed per 15 minutes per professional).
- `public.open_requests_for_me() returns table(booking_id uuid, service_name text, area text, starts_at timestamptz, duration_minutes integer, patient_first_name text, patient_price_minor integer, standard_price_minor integer, band_min_minor integer, band_max_minor integer, urgent boolean, open_until timestamptz, gender_preference text, private_request boolean, my_offer_minor integer, my_offer_note text)` — open requests the caller is eligible for plus private requests addressed to the caller.
- `public.make_offer(p_booking uuid, p_price integer, p_note text default null) returns uuid`; `public.withdraw_offer(p_booking uuid) returns void`.
- `public.offers_for(p_booking uuid) returns table(offer_id uuid, provider_id uuid, public_name text, gender text, experience_years integer, rating numeric, completed integer, cancellation_rate numeric, price_minor integer, note text, accepted_patient_price boolean, created_at timestamptz)` — sorted price, then rating.
- `public.choose_offer(p_offer uuid) returns void`; `public.repost_request(p_booking uuid, p_price integer) returns void`; `public.hand_to_care_team(p_booking uuid) returns void`.
- `private.tidy_open_requests() returns integer` — expires lapsed offers; cancels requests whose visit time passed with no deal (reason "No deal before the visit time", no fee).
- `request_booking` private requests: `respond_by` from the new timing (`least(now()+open_request_minutes, start−open_request_lead_minutes)`, minimum notice `min_notice_minutes`); a private request's professional may `make_offer`; patient accepts with `choose_offer`.
- [ ] DB tests (each its own `it`): band for 350000 = 250000–520000 and refusal outside it; post refused under 120 minutes' notice, window = min(60 min, start−60 min); idempotent retry; 4th open request refused; only eligible professionals (profession, area, availability, gender, not paused) see it, without address/phone; one live offer per professional, update and withdraw; `choose_offer` confirms with `accepted_at`, `price_minor` = offer, provider set, others `Lost`, chat thread readable by both; double choose refused (Review Focus 1); professional booked elsewhere → choose refused, booking still open; window lapse → offers `Expired`, `repost_request` reopens with new price in band, `hand_to_care_team` → `Pending Assignment` at standard price; female-only with no match → no offers, "No deal yet" (Review Focus 4); visit time passed → `tidy_open_requests` cancels; private request with 3-hour notice works, other professionals cannot see it, counter-offer chosen by patient; notifications created for professionals, patient and losers; two new requests within 15 minutes → one email row per professional (both in-app); the 31st offer change by one professional within an hour is refused.
- [ ] Run; FAIL. Implement migration 032; PASS. Commit `feat(bookings): open requests with price offers`.

### Task 3: Cancellation policy, partial refunds, strikes and pause
**Files:** Create `database/migrations/033_cancellation_policy.sql`, `tests/db/cancellations.test.ts`.
**Interfaces (produces):**
- `public.cancel_visit(p_booking uuid, p_reason_code text, p_note text default null) returns jsonb` — keys `late`, `refund_minor`, `fee_minor`, `strike`, `reopened`, `card_refund_due_minor`; callable by the booking's patient, its professional, or an administrator; `cancel_booking` becomes a wrapper (`other`, note = reason).
- `payments.refunded_minor integer not null default 0`; `private.refund_payment_part(p_payment uuid, p_refund_minor integer, p_note text, p_keep_for_provider boolean) returns void` (reverses the earning, then records the kept part as the professional's earning with commission).
- `public.lift_pause(p_provider uuid, p_reason text) returns void` (administrator, audited).
- `public.save_request_policy(...)` — one parameter per settings column from Global Constraints, administrator only, with bounds checks.
- [ ] DB tests: patient cancels an open request → free, offers `Lost`, offerers notified; patient cancels confirmed 7 h before → free, paid demo payment fully refunded; 5 h before → late, 80% refunded, 20% earning for the professional, history `late=true`; card payment late → `card_refund_due_minor` = 80%, no automatic refund; cash late → no money moves; professional cancels 20 h before → reopened as open request at agreed price, patient notified, paid payment refunded in full, no strike; 10 h before → strike; `unsafe_location` → no strike, administrators notified; < 70 min before → `Reassignment Required`, administrators alerted, strike (Review Focus 5); third strike in 30 days → `paused_until` = +7 days, paused professional sees no requests and their live offer cannot be chosen (Review Focus 3); `lift_pause` clears it (audited); administrator cancel → no fee, no strike; missing note for `other` refused; outsiders refused.
- [ ] Run; FAIL. Implement 033; PASS. Commit `feat(bookings): cancellation policy with fees, strikes and pause`.

### Task 4: Server layer — allow-list, actions, helpers
**Files:** Create `src/modules/requests/price.ts`, `src/modules/requests/actions.ts`, `src/modules/requests/status.ts`, `tests/unit/request-price.test.ts`, `tests/unit/request-status.test.ts`; modify `src/lib/database/data-client.ts` (functions + set-returning: `open_requests_for_me`, `offers_for`), `src/modules/care/action-definitions.ts`, `src/modules/bookings/validation.ts` (2-hour minimum for open/private).
**Interfaces (produces):**
- `priceBand(standardMinor: number, minPercent = 70, maxPercent = 150): { min: number; max: number }`; `clampToBand(priceMinor: number, band): number` (nearest Rs 100 inside the band).
- `requestPhase(b: { status: string; provider_id: string | null; open_until: string | null }, now?: number): "offers" | "no-deal" | null`; `cancellationOutcome(startsAt: string, role: "patient" | "provider", now?: number, policy?: { freeHours: number; strikeHours: number; feePercent: number }): { late: boolean; strike: boolean; feePercent: number }` (for the confirmation sheet; the database stays the authority).
- Action definitions (ops): `offer` → `make_offer`, `withdraw-offer` → `withdraw_offer`, `choose-offer` → `choose_offer`, `repost` → `repost_request`, `care-team` → `hand_to_care_team`, `cancel-visit` → `cancel_visit`, `lift-pause` → `lift_pause`, `request-policy` → `save_request_policy`.
- `postOpenRequest(prev: BookingFormState, form: FormData): Promise<BookingFormState>` — validates like `requestBooking`, calls `post_open_request`, maps errors to plain messages, redirects to the visit page with "Request posted. Offers usually arrive within minutes."
- [ ] Unit tests: `priceBand(350000)` → `{min:250000,max:520000}`; `priceBand(333300)` → `{min:240000,max:490000}` (Review Focus 2); `clampToBand(600000,…)` → 520000; `requestPhase` cases; `cancellationOutcome` 7 h patient → not late, 5 h → late 20%, provider 10 h → strike.
- [ ] Run; FAIL. Implement; PASS. Commit `feat(bookings): server actions and helpers for open requests`.

### Task 5: Patient screens
**Files:** Create `src/components/price-stepper.tsx`, `src/components/open-request-panel.tsx`, `src/components/cancel-visit-sheet.tsx`; modify `src/components/booking-wizard.tsx`, `src/app/dashboard/bookings/[id]/page.tsx`, `src/modules/bookings/status.ts` (labels "Getting offers", "No deal yet", "No professional found").
**Interfaces (consumes):** Task 4 helpers and ops; `chatPollDelay` for the offers refresh (`router.refresh()` with backoff while the window is open and the page visible).
- Wizard "who" step: three modes (open default, specific professional, care team); open mode adds the price step (`PriceStepper` with standard price and band); review button "Post request (open for 1 hour)".
- Visit page, open request: countdown to `open_until`, offer cards (name, initials/photo, gender, experience, rating, completed visits, cancellation rate, price, note, "Accepted your price") each with "Choose"; "Cancel request"; after the window: "Re-post" (stepper) and "Ask the care team".
- Confirmed visit: "Cancel visit" opens `CancelVisitSheet` (reasons, note, plain consequence from `cancellationOutcome`).
- [ ] Browser check in Task 8. Commit `feat(bookings): patient open requests and offers`.

### Task 6: Professional screens
**Files:** Create `src/components/open-request-card.tsx`; modify `src/modules/home/provider-today.tsx`, `src/modules/care/screens/bookings.tsx`, `src/app/dashboard/bookings/[id]/page.tsx` (professional cancel), `src/components/provider-request-card.tsx` (private request: accept / decline / offer my price).
- "Open requests" section on Today and Visits from `open_requests_for_me`, urgent first then by start; each card: service, area, time, patient's price vs standard, "Accept Rs X" (offer at the patient's price) or "Offer my price" (stepper + note), and the caller's offer status with "Withdraw".
- Paused banner when `paused_until > now` ("New requests are paused until … after 3 late cancellations").
- Confirmed visit: "I can't make this visit" → `CancelVisitSheet` with the strike warning.
- [ ] Commit `feat(bookings): professional open requests, offers and cancellation`.

### Task 7: Administrator live board and policy
**Files:** Create `src/modules/care/screens/requests.tsx`; modify `src/modules/care/screens/registry.ts` (admin section `requests`, nav label "Live requests"), `src/modules/care/screens/settings.tsx` (policy form → `request-policy`), `src/modules/home/admin-home.tsx` (open request count link), `src/app/dashboard/bookings/[id]/page.tsx` (offer and cancellation history for administrators).
- Board: open requests now (offer count, time left, oldest first), deals today, average agreed vs standard price (today and 30 days), cancellations (free, late, professional), strikes in 30 days and paused professionals with "Lift pause" (reason required).
- [ ] Commit `feat(admin): live requests board and request policy settings`.

### Task 8: Urdu, browser tests, Neon suites, docs
**Files:** Modify `src/i18n/messages/en.ts`, `src/i18n/messages/ur.ts`, `tests/e2e/layout.spec.ts` (add `/dashboard/requests` for admin and an open request page), `tests/integration/neon-care-workflows.mjs` (post → offer → choose → cancel); create `tests/e2e/open-requests.spec.ts`; update `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`.
- [ ] Every new patient/professional string has an Urdu entry (existing i18n parity test passes).
- [ ] `open-requests.spec.ts` against `release-test`: patient posts (price Rs 3,700) → demo nurse sees it without address → offers Rs 4,000 with a note → patient sees the offer and chooses → visit Confirmed at Rs 4,000, chat opens, address now visible to the nurse; second scenario: nurse cancels 20 h before → request reopened and the patient sees "Getting offers"; third: patient late-cancels a paid visit → receipt shows the refund; Urdu at 375 px.
- [ ] Apply 031–033 to `release-test`; run `test:workflows`, the four other Neon suites, `open-requests.spec.ts`, `layout.spec.ts`, `chat.spec.ts`, `booking-decisions.spec.ts`, `payments.spec.ts`.
- [ ] Full `npm.cmd test`, typecheck, lint, build; record results; commit `test: open requests end to end`; push the branch (no release).
