# Open requests with price offers — design

Owner-approved direction, 28 November 2026. Approach A (open requests inside today's bookings).

## Intent

Patients should get a verified professional quickly, without waiting for an administrator, at a price
both sides agree. The model is the ride apps Pakistanis already use (inDrive, Bykea): the patient posts a
request with a price, nearby professionals accept it or offer their own price, the patient picks one, and
the visit is confirmed. Administrators no longer approve each visit, but every request, offer, booking and
cancellation is recorded for them. The owner removed the SRS as a constraint: the goal is an app that is
easy, secure and serves more people.

## Goals

- A patient can post an **open request**: service, visit time (from 2 hours ahead), area, private address,
  optional female/male choice, and a price within **70–150%** of the service's standard price.
- Every eligible professional sees it at once and can **accept the patient's price** or **offer their own
  price** (within the same band) with a short note.
- The patient sees offers as they arrive (and is notified), picks one, and the visit is **confirmed
  instantly** — no administrator step. The request then disappears for everyone else.
- A request stays open for **1 hour**, or less when the visit is soon.
- A patient can still send a **private request to one professional**; nobody else sees it.
- A clear **cancellation policy** for patients and professionals, with reasons, fees and strikes.
- Notifications reach people quickly (in the app at once, by email within seconds), and daily visit
  reminders run on the live site.
- The administrator sees everything live and can adjust the policy numbers.

## Non-goals (this release)

- Care courses (multi-visit) keep today's flow.
- Live location tracking or "online now" status (the ride-app "within the hour" mode).
- WhatsApp/SMS delivery (comes later through the planned adapter).
- A paid real-time service; updates use the existing smart refresh.
- Automatic no-show handling; no-shows are reported through the existing concerns feature.

## Anti-goals (failure even if it works)

- Unsafe low prices or price-gouging: the band is enforced in the database, not only on screen.
- A professional learning the patient's address or full name before the visit is confirmed.
- Double booking a professional, or a patient confirming two professionals for one visit.
- Professionals flooded with emails, or patients sent a pile of old messages when this goes live.
- Losing the administrator's view: every step must be in the visit history and audit log.

## Constraints (existing rules that stay)

- The seven booking states stay (`Requested`, `Pending Assignment`, `Confirmed`, `In Progress`,
  `Completed`, `Cancelled`, `Reassignment Required`); Completed and Cancelled are terminal.
- Eligibility stays in `private.eligible` (verified, documents complete per migration 026, profession,
  area, availability, time off, no overlapping confirmed visit); the exclusion constraint on bookings is
  the final guard against double booking.
- A confirmed visit needs `accepted_at` (migration 019). Chat opens only after acceptance (022).
- Address and contact details stay hidden until acceptance, as for today's direct requests.
- Payment opens after confirmation; the booking's price is what the patient pays; commission is copied
  at request time and applied to the agreed price (028). Card refunds still happen in the Safepay
  dashboard.
- At most three active administrators (018). RLS and explicit grants enforce every rule; the screens are
  not the authority.
- English and Urdu for patient and professional screens; administrator screens stay English.

## Approaches considered

- **A. Open requests inside today's bookings (chosen).** An open request is a booking in `Requested` with
  no professional yet and an `open_until` time, plus a new offers table. Choosing an offer fills in the
  professional, agreed price and acceptance, and the visit becomes `Confirmed`. Reuses history, double
  booking protection, hidden address, chat, payments, earnings, safety, notifications and admin views.
- **B. A separate marketplace module** that creates a booking only when a deal is made. Cleaner on paper,
  but duplicates eligibility, history and admin views; two lists for the administrator.
- **C. A or B plus a paid real-time service.** Faster updates, but a new account and monthly cost; the
  smart refresh plus notifications is enough at this scale and this can be added later.

## The design

### 1. Booking modes

The booking wizard's "who" step offers three modes:

1. **Get offers from professionals near you** (recommended, default) — an open request.
2. **Choose a specific professional** — today's private request, with the shorter timing below.
3. **Let the care team choose** — today's `Pending Assignment` queue at the standard price.

### 2. Data

- `bookings`: add `open_until timestamptz` (set while a request is open), `patient_price_minor integer`
  (the price the patient posted) and `standard_price_minor integer` (the service price at request time).
  `price_minor` keeps meaning "the price the patient pays": it starts as the patient's price and becomes
  the agreed price when an offer is chosen. Add `late_cancellation boolean not null default false`.
- New `booking_offers`: `id`, `booking_id`, `provider_id`, `price_minor`, `note` (up to 200 characters),
  `status` (`Live`, `Withdrawn`, `Chosen`, `Lost`, `Expired`), `created_at`, `updated_at`. At most one
  `Live` offer per booking and professional (partial unique index). RLS: a professional reads their own
  offers; the booking's patient reads offers on their booking; administrators read all; nobody writes
  directly (functions only).
- `provider_profiles`: add `paused_until timestamptz` (strikes, below).
- New `cancellation_reasons` as fixed codes in a check constraint or lookup (see section 6), stored on
  `booking_history` with the free-text note in the existing `reason` column; add `reason_code text` and
  `late boolean` to `booking_history`.
- `settings` (administrator-adjustable, with these defaults): `open_request_minutes` 60,
  `min_notice_minutes` 120, `open_request_lead_minutes` 60, `price_band_min_percent` 70,
  `price_band_max_percent` 150, `patient_free_cancel_hours` 6, `late_cancel_fee_percent` 20,
  `provider_strike_hours` 12, `strike_limit` 3, `strike_window_days` 30, `pause_days` 7.
- Existing open request state is derived (`open_until > now()` and no professional); nothing depends on
  a job running. The daily job only tidies (marks lapsed offers `Expired`).

### 3. Price band

- Band = the service's standard price × 70% rounded **up** to the next Rs 100, up to × 150% rounded
  **down** to Rs 100. Example: Rs 3,500 → Rs 2,500 to Rs 5,200.
- The patient's price defaults to the standard price and moves in Rs 100 steps within the band.
- Offers use the same band (from `standard_price_minor`), so a professional's price can be below or above
  the patient's.
- Enforced in the database for requests and offers; the screen shows the band and the standard price.

### 4. Open request flow

1. **Post.** `request_booking` gains an open mode (no professional, a price). Checks: patient role, visit
   at least `min_notice_minutes` ahead and within 180 days, valid location, price in band, and at most
   one open request per patient overlapping the same time (and at most 3 open at once). `open_until` =
   the earlier of now + `open_request_minutes` and visit start − `open_request_lead_minutes`; refuse if
   that leaves under 10 minutes. Idempotent on `request_key` as today.
2. **Who sees it.** Professionals for whom `private.eligible` is true for that visit, who match the
   gender choice, are not paused, and have not withdrawn from it. A new `open_requests_for_me()` returns
   only safe fields: service, area, start, duration, patient's price, standard price and band, urgent
   flag (visit within 6 hours), time left, and the caller's own offer. No address, phone or full name
   (first name only).
3. **Offer.** `make_offer(p_booking, p_price, p_note)`: request still open, caller eligible, price in
   band; creates or updates the caller's single live offer. An offer equal to the patient's price is shown
   as "Accepted your price". `withdraw_offer(p_booking)` withdraws it. Limit: 30 offer changes per
   professional per hour.
4. **Patient sees offers.** `offers_for(p_booking)` (patient of that booking or administrator): price,
   note, "accepted your price", and the professional's public name, photo or initials, gender,
   experience, rating, completed visits and cancellation rate over the last 90 days. Sorted by price,
   then rating.
5. **Choose.** `choose_offer(p_offer)`: locks the booking; caller is its patient; request still open;
   offer `Live`; professional still eligible. Sets `provider_id`, `price_minor` = offer price,
   `accepted_at` = now, status `Confirmed`, clears `open_until`; offer → `Chosen`, all other live offers
   → `Lost`; history row ("Chose an offer at Rs X; standard Rs Y"). If the exclusion constraint fires
   (the professional was booked elsewhere a moment ago), the offer becomes unavailable and the patient is
   asked to choose another.
6. **No deal in time.** When the window ends, live offers expire. The patient can **re-post** (a new
   window; price may change within the band; the same booking row; previous offers stay in history as
   `Expired`) or **hand it to the care team** (status `Pending Assignment`, price back to standard).
   Re-posting is refused if the visit is now too soon.
7. **Visit time arrives with no deal.** The request shows as "No professional found" and is cancelled
   automatically (history reason "No deal before the visit time"; no fee) by the daily job; screens derive
   the state immediately, so nothing waits for the job.
8. **Labels.** `Requested` with `open_until` shows as "Getting offers" (patient) / "Open request"
   (professional, administrator); after the window, "No deal yet". Open requests are not part of the
   administrator's action queue (they need no approval) but appear on the live board and in visit lists.
   Legacy `Requested` rows without a professional or window keep today's "Pending review" handling.

### 5. Private request to one professional

- Today's flow (status `Requested` with a professional and `respond_by`), but `respond_by` uses the open
  request timing (`open_request_minutes` / `open_request_lead_minutes`, minimum notice
  `min_notice_minutes`) instead of the 24-hour window and 12-hour lead, so urgent private requests work.
- The professional can accept at the patient's price (`accept_booking`), decline (as today), or offer
  their own price in the band (`make_offer`); the patient then accepts that offer with `choose_offer`.
- Nobody else sees it.

### 6. Cancellation policy

Reason codes (one required; a note is required for "other", optional otherwise, up to 300 characters):

- Patient: plans changed, found other care, patient admitted to hospital, price or payment, other.
- Professional: emergency, illness, transport problem, unsafe location, schedule conflict, other.

Rules:

- **Patient cancels an open or private request** (no professional confirmed): free, any time; live
  offers → `Lost`; professionals who offered are notified.
- **Professional withdraws an offer**: free, any time before it is chosen.
- **Patient cancels a confirmed visit**: allowed until the visit starts.
  - At least `patient_free_cancel_hours` (6) before the start: free; an online payment is refunded in
    full automatically.
  - Later: allowed, marked late (`late_cancellation`). An online demo payment is refunded minus
    `late_cancel_fee_percent` (20%); the kept part becomes the professional's earning (commission applies
    as usual). A Safepay card payment is flagged "refund due: 80%" for the administrator to refund in the
    Safepay dashboard. Cash visits: no money moves; the late cancellation is recorded.
  - This replaces today's rule that patients cannot cancel inside the 24-hour cutoff
    (`cancellation_cutoff_hours` no longer limits patients; the column stays for compatibility).
- **Professional cancels a confirmed visit**: allowed until the visit starts, with a reason. The visit
  goes straight back out as an open request at the agreed price (a new window, if the visit is still at
  least 70 minutes away); otherwise it becomes `Reassignment Required` (the care team's urgent queue)
  and administrators are alerted. The patient is told either way. If the patient had already paid
  online, that payment is refunded in full (they pay the new professional after the new confirmation).
  - Cancelling less than `provider_strike_hours` (12) before the start is a **strike** (except reason
    "unsafe location", which alerts the administrator instead).
  - `strike_limit` (3) strikes within `strike_window_days` (30) pauses the professional for `pause_days`
    (7): no new requests or offers; existing confirmed visits stay. Administrators are alerted and can
    lift a pause early (audited).
- **Administrator cancels**: as today, any time with a reason; no fee and no strike.
- Every cancellation writes a history row (reason code, note, late flag, actor) and an audit entry.

### 7. Notifications

- In-app notification for: a new matching request (professionals), each new or changed offer (patient),
  chosen and lost offers (professionals), no deal in time (patient), every cancellation (the other side),
  a strike or pause (professional and administrators), and the daily visit reminder.
- **Email delivery on the live site** (part of this work): queued notification emails are sent within
  seconds of the action that created them (work that runs just after the page answers), and the daily
  job sends anything missed. Emails queued before this release are marked skipped and never sent.
  Addresses ending in `.test` keep going to the private development inbox.
- Professionals get at most one "new requests near you" email per 15 minutes (the in-app list always
  shows every request).
- **Daily visit reminders**: the daily job also runs the existing "Upcoming home visit" reminder for
  visits in the next 24 hours.

### 8. Screens

- **Patient — booking wizard**: the three modes; a price step with a stepper inside the band, the
  standard price shown, and a plain note that the band protects both sides; review → "Post request
  (open for 1 hour)".
- **Patient — open request page**: countdown, offers arriving as cards (the smart refresh, as in chat),
  "Choose" on each, "Cancel request"; when the window ends: "Re-post" (with the price stepper) or "Ask
  the care team".
- **Professional — "Open requests"** on Today and Visits: cards sorted urgent first, then by start time;
  service, area, time, patient's price against the standard price; "Accept Rs X" or "Offer my price"
  (stepper in the band, optional note); status of their own offers.
- **Both — cancel a confirmed visit**: a sheet with the reason list, the note, and a plain statement of
  the consequence before confirming (free or late with the fee; strike warning for professionals).
- **Administrator — live board**: open requests now (with offer counts and oldest), deals today, average
  agreed price against standard, cancellations (free, late, by professionals), strikes and paused
  professionals (with "lift pause"), and the policy settings above. Visit pages show the full offer and
  cancellation history.
- All new patient and professional text in English and Urdu; layouts checked at phone, tablet and desktop
  widths in both languages.

### 9. Security and privacy

- All rules in security-definer functions with explicit grants; clients never send a price outside the
  band, a professional id they are not, or a status.
- Professionals see area, time, service and first name only until confirmation.
- Rate limits: open requests per patient (3 open), offer changes per professional (30 per hour).
- Pausing, lifting a pause, refunds and cancellations are audited.

### 10. Testing

- PGlite database tests for: the band and rounding, eligibility and gender filtering, one live offer per
  professional, choosing (including two patients/two offers racing and a professional booked elsewhere),
  expiry and re-post, hand-over to the care team, private requests with counter-offers, every
  cancellation rule (free/late refunds, fee earning, card refund flag, professional re-open, strikes,
  pause and lift), privacy of fields and offers, and notification rows.
- Unit tests for band rounding, countdown and screen helpers.
- Playwright on `release-test`: post an open request → offer → choose → confirmed → chat; a counter-offer;
  a professional cancellation re-opening the request; a late patient cancellation with a partial refund;
  the administrator board; Urdu at phone width.
- Neon integration suites extended to the new functions; the full test run, typecheck, lint and build.

### 11. Release

Part of the one combined release (after the move to the client's accounts): back up the live database,
apply the migrations (notification delivery, then open requests), merge, check the live site. Existing
visits are unaffected; direct and care-team requests keep working.

## Benefits

- Patients get a confirmed professional in minutes instead of waiting for an administrator.
- Professionals control their price and which visits they take.
- Patients compare price, rating, experience and reliability before choosing.
- A booking model Pakistani users already know.
- The service grows without the administrator becoming the bottleneck, while the administrator still
  sees everything.

## Risks and how the design handles them

| Risk | Handling |
|---|---|
| Unsafe low or very high prices | 70–150% band enforced in the database; administrator-adjustable |
| Professionals not seeing requests in time | In-app list with smart refresh, email within seconds (throttled), urgent first |
| Double booking | Eligibility recheck on choosing plus the existing exclusion constraint |
| Address or identity exposed early | Safe fields only until confirmation |
| Unreliable professionals | Strikes, automatic pause, reliability shown with offers |
| Late patient cancellations | 6-hour free window, 20% fee to the professional, history for administrators |
| A flood of old emails at release | Pre-release queue marked skipped |

## Calls made by the designer (owner to check)

- A request for a visit less than about 70 minutes away cannot be posted (window plus travel time); the
  minimum notice is 2 hours.
- Re-posting reuses the same booking row; earlier offers stay visible in history as expired.
- When a professional cancels after the patient paid online, the patient is refunded in full and pays
  the new professional, rather than moving the payment.
- "Unsafe location" cancellations alert administrators instead of giving a strike.
- Professionals receive at most one email per 15 minutes about new requests.
- Handing to the care team returns the price to the standard price.

## Left to the builder

Exact screen copy and Urdu wording, card layout details, the refresh rhythm on the offers page (reuse the
chat backoff), migration split and naming, and helper names.
