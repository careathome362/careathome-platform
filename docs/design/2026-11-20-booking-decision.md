# Booking decision workflow (professional accepts or declines)

Status: draft for owner approval · 20 November 2026 · Week 6 target

## Why

SRS v1.0 says a booking begins as Pending and becomes Confirmed only after the
chosen professional accepts it (FR-020 – FR-024, BR-003). Today an administrator's
assignment confirms a visit directly, and professionals cannot accept or decline.
This is the main gap between the SRS and the product, and the Week 6 target in the
progress reports. The owner wants a premium, market-leading product, not a minimal
FYP pass.

## Agreed behaviour (owner approved, option A: professional decides, admin as backup)

**Patient**

- Picks a professional while booking (from search, or from a list of professionals
  free at the chosen time inside the booking form) or ticks "Let the care team choose".
- A chosen professional is checked at submission: verified, active, offers the
  service, covers the area, has an availability window and no clash. If not, the
  patient is told before the request is saved.
- The visit shows "Pending · waiting for {name} to respond" with a respond-by time.
- Notified when accepted (Confirmed) or declined. After a decline they can pick
  another professional or leave it to the care team.

**Professional**

- "Requests for you" list at the top of Visits & bookings and on the overview,
  plus a notification for each new request.
- Before accepting they see service, duration, price, date/time, area, patient
  first name and initial, and respond-by time. The street address, full patient
  name and booking history become visible only after acceptance.
- Accept: availability is rechecked and the database conflict rule prevents double
  booking. Decline: a reason is required.
- Must answer by the respond-by time, otherwise the request goes to the admin queue.

**Administrator**

- Queue contains: requests with no professional chosen, declined requests, and
  requests not answered by the deadline (plus the existing Reassignment Required).
- "Assign and confirm visit" becomes "Offer to a professional"; the professional
  still has to accept. Anyone who declined that visit is not offered it again.
- Cancel, reschedule and full history stay as today.

**On-screen status names** use SRS wording; stored values are unchanged:

| Stored status | Shown as |
|---|---|
| Requested (with a professional) | Pending |
| Requested (no professional, older rows only) | Pending review |
| Pending Assignment | Finding a professional |
| Reassignment Required | Finding a new professional |
| Confirmed, In Progress, Completed, Cancelled | unchanged |

## Goals, non-goals, anti-goals

Goals: FR-020 – FR-024, FR-036, FR-037 and BR-003 fully met; clear status and next
step for every role; enforced in the database, not only the UI.

Non-goals (this piece): offering one request to several professionals at once,
auto-accept, professional-set prices, care courses (next piece), chat, SMS or push
notifications, a scheduled job platform, payment changes.

Anti-goals (failure even if it works): a visit shown or stored as Confirmed without
the professional's acceptance; a double-booked professional; a patient's address or
history visible to a professional who has not accepted; payments, reviews, records
or reminders breaking.

## Approaches considered

1. **Extend the existing booking flow (chosen).** Attach the professional at
   request time, add accept/decline actions, turn assignment into an offer, keep
   the seven stored statuses and relabel on screen. Smallest change; everything
   downstream already starts from Confirmed, which keeps its meaning.
2. **Separate offers table, several professionals asked at once.** More flexible,
   but a second source of truth for who is assigned and more to test; the agreed
   flow asks one professional at a time.
3. **Rename the stored status to Pending.** Matches SRS wording in the database,
   but every function using the old value must change at the same instant as the
   live code on the shared database. The on-screen label achieves the same result.

## Design

### Data (migration `019_booking_decisions.sql`)

- `bookings.respond_by timestamptz null`: deadline for the current professional's
  decision; null when no decision is awaited.
- `bookings.accepted_at timestamptz null`: set when the current professional
  accepts; cleared whenever the professional changes.
- `booking_declines(booking_id, provider_id, reason, created_at)`, unique per
  booking and provider; used to avoid re-offering and for admin context. Readable
  by the booking's patient and administrators, not by other professionals.
- Backfill: every existing booking that already has a professional gets
  `accepted_at` (time of its first Confirmed history row, else now), so current
  confirmed, in-progress, completed and reassignment visits stay visible to their
  professionals after the access rule changes.
- `settings.decision_window_hours` (default 24, 1 – 72) and
  `settings.decision_lead_hours` (default 12, 1 – 48).
- Respond-by rule: `least(now() + window, starts_at − lead)`. It must be at least
  one hour from now, otherwise the request or offer is refused with a clear
  message. With defaults, visits need booking at least 13 hours ahead.

### Database actions (security definer, explicit grants, history row per change)

- `request_booking(..., p_provider uuid default null)` replaces the 5-argument
  version (dropped). With a professional: eligibility check, `provider_id` set,
  status Requested, `respond_by` set. Without: status Pending Assignment directly.
  Older calls without `p_provider` keep working.
- `accept_booking(p_booking)`: caller is the booking's professional, status
  Requested, `accepted_at` null, `respond_by > now()`, eligibility rechecked;
  sets Confirmed, `accepted_at`, `busy_until`; the existing exclusion constraint is
  the final guard against double booking.
- `decline_booking(p_booking, p_reason)`: caller is the booking's professional,
  status Requested and not accepted; records the decline, clears `provider_id` and
  `respond_by`, sets Pending Assignment, history reason "Declined: …".
- `assign_booking` becomes the offer: allowed from Pending Assignment, Reassignment
  Required, or Requested past its `respond_by`; refuses professionals in
  `booking_declines` for that booking; sets `provider_id`, status Requested,
  `respond_by`, clears `accepted_at`. Never sets Confirmed.
- `choose_provider(p_booking, p_provider)`: the booking's patient picks another
  professional when the visit is in Pending Assignment or its request is past
  `respond_by`; same eligibility and decline checks as an offer; sets Requested
  and `respond_by`.
- `provider_requests(p_booking uuid default null)`: returns the safe pre-acceptance
  fields above for the caller's open requests.
- `reschedule_booking`: for an open request, recheck the professional's
  eligibility at the new time and recompute `respond_by`; if no longer eligible,
  move it to the admin queue.
- `expire_overdue_requests()`: moves overdue requests to the admin queue with a
  "No reply by deadline" history row. Callable by administrators and the worker
  role. Until a scheduler exists, overdue state is also derived in queries
  (`respond_by < now()`), so nothing depends on the job running.
- `prefer_provider` and `queue_booking` are kept for older rows and clients
  (Requested rows with no professional still go through the review queue).
- Cancelling an open request works as today; the professional is notified and the
  request disappears from their list (their visit page says it is no longer open).
- `save_settings` gains `p_window` and `p_lead` with defaults, so older calls keep
  working; the "settings" email-code purpose includes both fields. New functions
  are added to the data client's allowed RPC list.

### Access rules

- Professional row access to `bookings` requires `accepted_at is not null`
  (patient and admin access unchanged). Booking history follows booking access, so
  it is hidden until acceptance too. Open requests are read only through
  `provider_requests`.
- Notification titles become specific: "New visit request: respond by …",
  "Your visit is confirmed", "{name} couldn't take this visit", "No reply yet:
  your care team is finding a professional".

### Screens

- Booking form: after date, time and area, a "Who" step lists professionals free
  at that time (existing search function with the start time), with "Let the care
  team choose" as the first option; a preselected professional from search is kept.
- Visits & bookings and overview (professional): "Requests for you" cards with
  Accept and Decline (reason choice plus note); notification links open the same
  card on the visit page.
- Visit page (patient): "Pending · waiting for {name}", respond-by time, and after
  a decline a "Choose another professional" action.
- Visit page (admin): "Offer to a professional" panel; shows previous declines.
- Settings (admin): response window and lead time fields.
- One shared status-label function for badges, lists and guidance text.

### Testing and delivery

- Database tests on an in-memory Postgres (PGlite) committed under `tests/db`,
  run by `npm test` in CI: every transition, access rule and refusal above.
- Unit tests for status labels and the respond-by rule; Neon integration test,
  seed script and admin browser test updated to the new flow.
- A free Neon development branch, created by the owner, for end-to-end checks
  before the live database changes. The migration and fixture guards gain that
  branch's endpoint as a second approved target.
- Migration and code go live together after the admin-limit branch (018) merges;
  for a few minutes the live demo may show old labels with the new rules.

## Builder's calls (marked as such)

- Respond-by minimum of one hour.
- Default notice: with a 24-hour window and 12-hour lead, visits must be booked at
  least 13 hours ahead (administrators can shorten the lead time in Settings).
- Decline reasons: "Not available at this time", "Outside my area", "Service not
  suitable", "Other" (note required for Other).
- Patient name shown before acceptance: first name and last initial.
- PGlite added as a development dependency for database tests.
- Design documents live in `docs/design/` rather than a tool-specific folder.
