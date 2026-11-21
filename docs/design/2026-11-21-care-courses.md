# Care courses (multi-visit plans booked upfront)

Status: draft for owner approval · 21 November 2026 · Week 6 target

## Why

SRS v1.0 section 4.5 (FR-029 – FR-033, BR-006) asks for care courses: a planned series of home
visits with planned, completed and remaining counts, progress that changes only through an
authorised visit action, a derived course status, and completed visits never exceeding the plan.
The progress reports list care courses with the Week 6 booking work. An earlier brief (SRS v1.1,
docs/DECISIONS.md) deferred multi-session packages; the owner has since chosen SRS v1.0 and asked
for courses, which overrides that deferral. The owner wants a premium product.

## Agreed behaviour (owner approved: book the whole course upfront)

**Booking (patient)**
- The booking form offers **Single visit** or **Care course**. A course has a service, 2 – 12
  visits, and a weekly schedule: 1 – 3 weekdays at one time of day, starting from a first date
  and time. All visits fall inside the usual 180-day limit; the first needs the 13-hour notice.
- The patient chooses a professional or lets the care team choose, as for single visits.
- With a chosen professional, every date is checked before sending; clashing dates are listed so
  the patient can change the schedule or the professional.

**Deciding (professional)**
- The course arrives as one request listing every date. **Accept course** confirms every visit
  at once; **Decline course** (with a reason) sends the whole course to the administrator.
- The administrator offers the whole course to another professional, who must also accept. The
  patient may also choose another professional for the whole course (builder's call, below).

**During the course**
- Each visit is an ordinary visit: started and completed with a visit record by the professional.
  Only completion moves the progress count.
- The patient may cancel or reschedule one visit within the usual cutoff once the course is
  accepted. A cancelled visit drops out of the plan and is shown as cancelled. The course is
  complete when every remaining visit is completed.
- The patient may cancel the whole course: every future visit outside the cutoff is cancelled;
  any inside the cutoff stay and the screen says to contact the care team.
- If the professional is suspended, deactivated or back under review, the remaining visits return
  to the administrator, who offers them together to one professional.

**Course status** (derived, never stored): **Pending** (some remaining visit not yet accepted and
none completed), **Not Started**, **In Progress**, **Completed**, **Cancelled** (every visit
cancelled and none completed). If visits are waiting for a new professional after at least one
was completed, the status stays In Progress and the course page notes how many visits need a new
professional.

**Counts**: planned = visits not cancelled; completed = visits Completed; remaining = planned −
completed; cancelled shown separately. Payment stays per visit; the course shows the total price.

## Goals, non-goals, anti-goals

Goals: FR-029 – FR-033 and BR-006 met and enforced in the database; one request and one decision
for a whole course; clear progress for patient, professional and administrator.

Non-goals: adding visits to a course after it is created, different times on different days,
course discounts or bundle pricing (BR-007 keeps pricing open), a professional proposing a plan
after an assessment visit, splitting a course across several professionals.

Anti-goals: a course partly accepted; completed count above planned; course status that disagrees
with its visits; notification floods (one per visit) for course-wide changes; individual course
visits being accepted, declined, offered or chosen on their own.

## Approaches considered

1. **Course record grouping ordinary visits (chosen).** A `care_courses` row holds the plan and
   each visit is a normal booking with `course_id`. Course actions change all its visits in one
   transaction. Counts and status are derived from visits. Reuses records, payments, reminders,
   reschedule, cancel and the double-booking constraint.
2. **Separate course-session table.** Duplicates visit behaviour (records, payments, conflicts).
3. **One booking with a repeat rule generating visits later.** Cannot check every date before
   acceptance, which upfront acceptance needs.

## Design

### Data (migration `021_care_courses.sql`)
- `care_courses(id, patient_id → patient_profiles, service_id → services, planned_visits integer
  2 – 12, weekdays smallint[] (ISO 1 = Monday … 7), first_start timestamptz, request_key uuid,
  created_at)`, `unique(patient_id, request_key)`, RLS: patient owner, administrators, and a
  professional who has accepted any of its visits.
- `bookings.course_id uuid null references care_courses`. A course never has more bookings than
  `planned_visits`.

### Schedule
- `public.course_schedule(p_first_start timestamptz, p_weekdays integer[], p_visits integer)
  returns timestamptz[]`: the first start, then the following days whose weekday (in the settings
  timezone) is listed, at the same local time, until `p_visits` dates. The first start's weekday
  must be listed. Refuses 1 or more than 3 distinct weekdays outside 1 – 7, visits outside 2 – 12,
  or a last date beyond 180 days. Used by both the form preview and the request, so they agree.
- `public.course_candidates(p_service uuid, p_area text, p_starts timestamptz[])` returns verified
  professionals eligible for every start (same columns as the existing search), for the form.
- `public.course_conflicts(p_provider uuid, p_service uuid, p_area text, p_starts timestamptz[])
  returns timestamptz[]`: the starts at which that professional is not eligible.

### Course actions (security definer, explicit grants, history per visit, one notification each)
- `request_course(p_service, p_first_start, p_weekdays, p_visits, p_address, p_area,
  p_request_key, p_provider default null) returns uuid`: idempotent per request key; builds the
  schedule; minimum notice on the first visit; with a professional, every date must be eligible
  (else `Professional unavailable`); creates the course and its visits — Requested with the
  professional and one shared `respond_by` (from the first visit), or Pending Assignment.
- `accept_course(p_course)`: caller is the professional on every open visit; all Requested, not
  accepted, `respond_by > now()`; rechecks every visit; confirms all in one transaction (the
  exclusion constraint is the final guard). Errors as for single visits.
- `decline_course(p_course, p_reason)`: records a decline for each visit, returns all to Pending
  Assignment.
- `offer_course(p_course, p_provider, p_reason)` (administrator) and
  `choose_course_provider(p_course, p_provider)` (patient): for the course's remaining future
  visits in Pending Assignment, Reassignment Required or overdue Requested; refuses a professional
  who declined any visit of the course; every visit must be eligible; sets them Requested with one
  `respond_by`.
- `cancel_course(p_course, p_reason) returns integer`: patient owner or administrator; cancels
  future non-terminal visits (patients only those outside the cutoff); returns the count.
- Existing single-visit functions: `accept_booking`, `decline_booking`, `assign_booking` and
  `choose_provider` refuse course visits (message `Use the course actions for this visit`);
  `reschedule_booking` refuses a course visit that is not yet accepted. `cancel_booking`,
  `start_visit`, `complete_visit` and per-visit rescheduling after acceptance work unchanged.
  Cancelling one visit of a course that is still pending is allowed; the course decision then
  covers the remaining visits.
- `expire_overdue_requests` and `release_provider` handle course visits together and send one
  notification per person per course.
- Notifications: per-visit history rows written by course actions use reasons starting
  `Course:`; `booking_event` skips those, and each course action notifies once:
  `New care course request: N visits, respond by …`, `Care course request sent to <name>`,
  `Your care course is confirmed`, `<name> couldn't take this care course`, `Care course
  cancelled`.

### Reading progress
- `public.course_overview(p_course uuid default null)` (security invoker, reads visits through
  existing access rules): course, service, professional, planned, completed, remaining, cancelled,
  status, next visit, total price. `public.provider_requests` gains `course_id` so open course
  visits group into one request card.

### Screens
- Booking form: Single visit / Care course; for a course, number of visits and weekday choices;
  the "Who" step lists professionals free on every date; the review lists every date.
- New workspace section **Care courses** (patients, professionals, administrators): list with
  progress bar, counts and status; course page `/dashboard/courses/[id]` with dates, linked
  visits, and role actions (cancel course; offer course; choose another professional).
- Requests for you: a course card listing all dates with Accept course / Decline course.
- Visit page: "Visit 2 of 6 · Part of a care course" with a link to the course; single-visit
  offer/choose/accept panels hidden for course visits, replaced by a link to the course page where
  the course-level action lives.
- Course page for a professional who has not accepted yet: built from that professional's
  `provider_requests` rows for the course (dates, area, patient label, respond-by) with Accept
  course / Decline course; if none are open, "This request is no longer open".

### Testing and delivery
- PGlite database tests for the schedule rules, every course action and refusal, progress and
  status derivation, FR-033, notification counts, and single-visit functions refusing course
  visits. Unit tests for progress display helpers. Neon integration and browser tests written for
  the owner's development branch. Migration 021 follows 018 – 020 and ships with them.

## Builder's calls (marked as such)
- Patients may choose another professional for a whole course after a decline or missed deadline
  (parity with single visits).
- Whole-course cancellation skips visits inside the cutoff rather than refusing.
- A course page and a Care courses section rather than mixing courses into the visits list.
- Weekly schedule only (1 – 3 weekdays, one time); 2 – 12 visits.
- The demo data script adds one synthetic accepted course (4 visits, 1 completed) for the
  presentation.
