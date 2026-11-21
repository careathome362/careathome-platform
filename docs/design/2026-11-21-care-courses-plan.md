# Care Courses Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Patients book a whole care course (2 – 12 weekly visits) that one professional accepts or declines at once, with progress derived from the course's visits.

**Architecture:** Migration `021_care_courses.sql` adds a `care_courses` plan row and `bookings.course_id`; course actions change all of a course's visits in one transaction; counts and status are derived by `course_overview`. Screens add a course mode to the booking form, a Care courses section, a course page and course request cards.

**Tech Stack:** PostgreSQL (Neon; PGlite 0.5.15 in tests), Next.js 16 App Router server actions, React 19, TypeScript strict, Zod 4, Vitest 5, Playwright.

**Spec:** `docs/design/2026-11-21-care-courses.md`

## Global Constraints

- Branch `feat/care-courses` on top of `feat/srs-gap-closure` (migrations 018 – 020). New migration: `database/migrations/021_care_courses.sql`.
- Course size 2 – 12 visits; 1 – 3 distinct ISO weekdays (1 = Monday … 7 = Sunday); one local time of day in the settings timezone; first start on a listed weekday; every visit within 180 days; first visit obeys `private.decision_deadline` (13-hour minimum notice with defaults).
- Course status values exactly: `Pending`, `Not Started`, `In Progress`, `Completed`, `Cancelled`. Derivation (planned = visits not Cancelled, completed = Completed, cancelled = Cancelled, remaining = planned − completed): planned = 0 → Cancelled; remaining = 0 → Completed; completed = 0 and any remaining visit in Requested / Pending Assignment / Reassignment Required → Pending; completed = 0 → Not Started; otherwise In Progress.
- History rows written by course actions have reasons starting `Course: `; `private.booking_event` sends nothing for them; each course action sends one notification per person.
- Notification titles exactly: professional `New care course request: <N> visits, respond by <Dy DD Mon, HH12:MI AM>`; patient `Care course request sent to <public_name>`; patient (no professional) `Care course request received: your care team will find a professional`; accept: patient `Your care course is confirmed`, professional `Care course confirmed`; decline: patient `<public_name> couldn't take this care course`; cancel: patient and accepted professional `Care course cancelled`; expiry: patient `No reply yet: your care team is finding a professional for your care course`, previous professional `A care course request expired without a reply`; release: patient `Your care course needs a new professional`.
- New database errors (also added to the app's allowed messages): `Choose 1 to 3 weekdays`, `Choose 2 to 12 visits`, `Start on one of the chosen weekdays`, `Choose a course within 180 days`, `Use the course actions for this visit`, `Reschedule course visits after the professional accepts`. Reused: `Professional unavailable`, `Visit too soon for a decision`, `Request is no longer open`, `You are no longer available for this visit`, `This professional already declined this visit`, `Reason is required`, `Provider is ineligible or unavailable for this visit`.
- SQL functions: `security definer set search_path=''` except `course_overview` (security invoker), explicit revoke/grant to `authenticated`.
- Windows: `npm.cmd`/`npx.cmd`. Required checks: typecheck, lint, `npm.cmd test`, build. Synthetic data only.

## Review Focus

1. Weekdays that wrap the week (first start Thursday, weekdays Thu and Mon) produce Thu, Mon, Thu, Mon… in Asia/Karachi time, never a Monday before the first Thursday. (Task 1 test.)
2. A patient cancels one visit of a pending course, then the professional accepts: the remaining visits confirm and planned drops by one. (Task 3 test.)
3. A professional's two courses overlap on one date: accepting the second fails and none of its visits are confirmed. (Task 3 test.)
4. A professional opens a single course visit and tries to accept it alone: refused with `Use the course actions for this visit`; the page shows the course card instead. (Task 3 test, Task 9 page.)
5. Course-wide changes send exactly one notification per person, not one per visit. (Task 4 test.)

---

### Task 1: Course table and schedule

**Files:** Create `database/migrations/021_care_courses.sql`, `tests/db/course-schedule.test.ts`

**Interfaces — Produces:**
- Table `public.care_courses(id uuid pk default gen_random_uuid(), patient_id uuid not null → patient_profiles, service_id uuid not null → services, planned_visits integer not null check 2 – 12, weekdays smallint[] not null, first_start timestamptz not null, request_key uuid not null, created_at timestamptz default now(), unique(patient_id, request_key))`, RLS enabled (policy in Task 5), `grant select ... to authenticated`.
- `bookings.course_id uuid references care_courses(id)` plus index on it.
- `public.course_schedule(p_first_start timestamptz, p_weekdays integer[], p_visits integer) returns timestamptz[]` (stable).

- [ ] **Step 1: Failing tests** — `weekly dates on chosen weekdays at the same local time` (first Mon 10:00 Karachi, weekdays {1,4}, 4 visits → Mon, Thu, next Mon, next Thu, each 10:00 Karachi); `weekdays that wrap the week keep their order` (first Thu, {4,1}, 4 → Thu, Mon, Thu, Mon); `refuses a first start on an unlisted weekday` → `Start on one of the chosen weekdays`; `refuses 0 or 4 weekdays and out-of-range days` → `Choose 1 to 3 weekdays`; `refuses 1 or 13 visits` → `Choose 2 to 12 visits`; `refuses a schedule ending beyond 180 days` (first in 170 days, weekly, 4 visits) → `Choose a course within 180 days`.
- [ ] **Step 2:** `npx.cmd vitest run tests/db/course-schedule.test.ts` → FAIL.
- [ ] **Step 3:** Implement; local weekday from `extract(isodow from p_first_start at time zone <settings timezone>)`; step one day at a time in local time; duplicates in `p_weekdays` count once.
- [ ] **Step 4:** Run → PASS; `npx.cmd vitest run tests/db` → PASS.
- [ ] **Step 5:** Commit `feat(db): care course plan and weekly schedule`.

### Task 2: Candidates, conflicts and requesting a course

**Files:** Modify `021_care_courses.sql`; Create `tests/db/course-requests.test.ts`

**Interfaces — Consumes:** `course_schedule`, `private.eligible`, `private.decision_deadline`. **Produces:**
- `public.course_candidates(p_service uuid, p_area text, p_starts timestamptz[]) returns table(id uuid, public_name text, experience_years integer, rating numeric, review_count bigint)` — verified, active, eligible for every start, ordered by name.
- `public.course_conflicts(p_provider uuid, p_service uuid, p_area text, p_starts timestamptz[]) returns timestamptz[]`.
- `public.request_course(p_service uuid, p_first_start timestamptz, p_weekdays integer[], p_visits integer, p_address text, p_area text, p_request_key uuid, p_provider uuid default null) returns uuid` (course id). Patient only; idempotent on request key; address/area rules as `request_booking`; visits get the service price, `busy_until` with travel buffer, `course_id`; with professional: all eligible else `Professional unavailable`, status Requested, one `respond_by = private.decision_deadline(first start)`; without: Pending Assignment (still enforcing the deadline rule). History reason `Course: patient chose a professional` / `Course: patient asked the care team to choose`.

- [ ] **Step 1: Failing tests** — `course with an eligible professional creates pending visits sharing one deadline` (4 visits, all Requested, same provider, same respond_by); `course without a professional waits in the queue`; `a clash on any date refuses the whole course` (time off on the third date → `Professional unavailable`, no course or bookings created); `course_conflicts lists exactly the clashing dates`; `course_candidates excludes someone busy on one date`; `retrying with the same key returns the same course`; `first visit inside the notice period is refused` → `Visit too soon for a decision`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement and grant. **Step 4:** `npx.cmd vitest run tests/db` → PASS.
- [ ] **Step 5:** Commit `feat(db): request a whole care course with every date checked`.

### Task 3: Deciding, offering, choosing, cancelling; single-visit guards

**Files:** Modify `021_care_courses.sql`; Create `tests/db/course-decisions.test.ts`

**Interfaces — Produces:**
- `public.accept_course(p_course uuid)`, `public.decline_course(p_course uuid, p_reason text)`, `public.offer_course(p_course uuid, p_provider uuid, p_reason text)`, `public.choose_course_provider(p_course uuid, p_provider uuid)`, `public.cancel_course(p_course uuid, p_reason text) returns integer`. "Open visits" = the course's visits with status Requested and `accepted_at` null. "Queue visits" = future visits in Pending Assignment, Reassignment Required, or overdue Requested.
- Accept: caller is the professional on every open visit, at least one open visit, all `respond_by > now()`, every visit eligible (`exclusion_violation` → `You are no longer available for this visit`), all set Confirmed / `accepted_at` / `busy_until`; reasons `Course: professional accepted`.
- Decline: reason 3 – 500 else `Reason is required`; one `booking_declines` row per open visit; all to Pending Assignment, provider and `respond_by` cleared; reasons `Course: declined: <reason>`.
- Offer (admin) / choose (patient owner): queue visits only (else `Booking must be in an assignment queue with a future time and reason` / `Request is no longer open`); refuse a professional with any decline on the course; every queue visit eligible (offer: `Provider is ineligible or unavailable for this visit`; choose: `Professional unavailable`); set Requested with one deadline from the earliest queue visit.
- Cancel: patient owner or admin; reason required; cancels future non-terminal visits (patients: only outside the cutoff); returns the number cancelled; reasons `Course: cancelled: <reason>`.
- Guards: `accept_booking`, `decline_booking`, `assign_booking`, `choose_provider` raise `Use the course actions for this visit` when `course_id` is set; `reschedule_booking` raises `Reschedule course visits after the professional accepts` for a course visit that is not accepted.

- [ ] **Step 1: Failing tests** — `accepting confirms every visit`; `declining returns every visit to the queue with a decline each`; `another professional cannot accept the course`; `overlapping courses: the second accept confirms nothing` (Review Focus 3); `cancelling one pending visit then accepting confirms the rest` (Review Focus 2); `admin offer needs acceptance and skips decliners`; `patient can choose another professional for the course after a decline`; `cancel_course cancels future visits and skips those inside the cutoff for patients`; `single-visit actions refuse course visits` (Review Focus 4); `course visits reschedule only after acceptance`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement and grant. **Step 4:** `npx.cmd vitest run tests/db` → PASS (earlier suites included).
- [ ] **Step 5:** Commit `feat(db): course-wide decisions, offers, choice and cancellation`.

### Task 4: Notifications, expiry, release and course-aware requests

**Files:** Modify `021_care_courses.sql`; Create `tests/db/course-notifications.test.ts`

**Interfaces — Produces:**
- `private.booking_event` returns early when `new.reason like 'Course:%'`.
- `private.notify_course(p_course uuid, p_user uuid, p_title text, p_key text)` helper used by course actions (event key `course:<course id>:<action>:<random>` so each action notifies once per person).
- `expire_overdue_requests` and `private.release_provider` write `Course: no reply by deadline` / `Course: <reason>` for course visits and notify once per course (titles in Global Constraints).
- `public.provider_requests` (dropped and recreated) adds a final column `course_id uuid`.

- [ ] **Step 1: Failing tests** — one per title in Global Constraints asserting the right user receives it; `a 6-visit course request sends one notification to each person` (Review Focus 5); `expiry and release send one course notification`; `provider_requests returns course_id for course visits and null for single visits`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** `npx.cmd vitest run tests/db` → PASS.
- [ ] **Step 5:** Commit `feat(db): one notification per course change`.

### Task 5: Progress, status and course access

**Files:** Modify `021_care_courses.sql`; Create `tests/db/course-progress.test.ts`

**Interfaces — Produces:**
- Policy `care_courses_read`: active user and (patient owner, or admin, or exists a visit of the course with `provider_id = auth.uid()` and `accepted_at` not null).
- `public.course_overview(p_course uuid default null) returns table(id uuid, service_name text, provider_id uuid, provider_name text, planned integer, completed integer, remaining integer, cancelled integer, status text, needs_new_professional integer, next_visit timestamptz, total_price_minor integer, currency text, weekdays smallint[], first_start timestamptz)` — security invoker over `care_courses` and `bookings`; `needs_new_professional` counts Pending Assignment and Reassignment Required visits; `next_visit` is the earliest future Confirmed visit; total sums non-cancelled prices.

- [ ] **Step 1: Failing tests** — `status moves Pending → Not Started → In Progress → Completed` (accept, complete one, complete rest via owner-set times and `start_visit`/`complete_visit`); `cancelled visits leave the plan and completion follows the rest`; `all visits cancelled is Cancelled`; `completed never exceeds planned` (FR-033: try completing a cancelled visit → refused; counts hold); `in-progress course with a released visit shows needs_new_professional`; `patients see their courses, accepted professionals see theirs, others see none`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement and grant. **Step 4:** `npx.cmd vitest run tests/db` → PASS.
- [ ] **Step 5:** Commit `feat(db): derived course progress and access`.

### Task 6: Course display helpers

**Files:** Create `src/modules/courses/display.ts`, `tests/unit/course-display.test.ts`; Modify `src/modules/care/types.ts`

**Interfaces — Produces:** `weekdayLabel(days: number[]): string` (`[1,4]` → `Mon & Thu`, `[1,3,5]` → `Mon, Wed & Fri`); `progressPercent(completed: number, planned: number): number` (0 when planned 0, rounded); `courseStatusTone(status: string): "success" | "amber" | "danger" | "neutral"`; types `CourseOverview` (columns of `course_overview`) and `ProviderRequest.course_id: string | null`.

- [ ] Steps: failing tests with those exact values → implement → `npx.cmd vitest run tests/unit` PASS → commit `feat: course display helpers`.

### Task 7: Server actions and allowed lists

**Files:** Modify `src/modules/care/action-definitions.ts`, `src/modules/care/action-errors.ts`, `src/modules/care/actions.ts` (back-path pattern also allows `/dashboard/courses/<uuid>`; decline-course reason composed like `decline`), `src/lib/database/data-client.ts` (tables: `care_courses`; functions: `course_schedule`, `course_candidates`, `course_conflicts`, `request_course`, `accept_course`, `decline_course`, `offer_course`, `choose_course_provider`, `cancel_course`, `course_overview`), `src/modules/bookings/available.ts`; Create `src/modules/courses/actions.ts`, `tests/unit/course-actions.test.ts`

**Interfaces — Produces:**
- Ops: `accept_course {p_course}`, `decline_course {p_course, p_reason}`, `offer_course {p_course, p_provider, p_reason}`, `choose_course {p_course, p_provider}` → `choose_course_provider`, `cancel_course {p_course, p_reason}`; all `tab: "courses"`.
- `requestCourse(previous: BookingFormState, form: FormData): Promise<BookingFormState>` (server action) — fields `service, start, weekdays[] (1 – 7), visits (2 – 12), address, area, requestKey, provider ('' or uuid)`; maps database errors to patient copy; redirects to `/dashboard/courses/<id>?message=…`.
- `coursePreview(input: {start: string; weekdays: number[]; visits: number}): Promise<{ dates: string[]; error?: string }>` and `courseProfessionals(input: {service: string; area: string; dates: string[]}): Promise<AvailableProfessional[]>` in `available.ts`.

- [ ] Steps: failing schema/allowed-message/`safeError` tests → implement → `npx.cmd vitest run tests/unit` PASS, typecheck → commit `feat: care course actions`.

### Task 8: Course mode in the booking form

**Files:** Modify `src/components/booking-wizard.tsx`, `src/app/dashboard/new/page.tsx`

- Step 1 adds a **Single visit / Care course** choice; for a course: `Number of visits` (2 – 12) and weekday checkboxes (max 3, first start's weekday pre-ticked). Moving to "Who" calls `coursePreview` (shows errors inline) then `courseProfessionals`; the review lists every date and the total price; the form submits to `requestCourse` in course mode.
- [ ] Steps: implement → typecheck, lint → commit `feat: book a care course from the booking form`.

### Task 9: Care courses section, course page, request cards, visit badge

**Files:** Create `src/modules/care/screens/courses.tsx`, `src/app/dashboard/courses/[id]/page.tsx`, `src/components/course-request-card.tsx`, `src/components/course-progress.tsx`; Modify `src/modules/care/screens/registry.ts`, `src/components/workspace-shell.tsx` (menu item `Care courses`, all roles), `src/modules/care/screens/bookings.tsx` and `src/app/dashboard/page.tsx` (group course rows from `provider_requests` into one `CourseRequestCard`), `src/app/dashboard/bookings/[id]/page.tsx` (course badge "Visit n of N · Part of a care course" linking to the course; hide single-visit accept/offer/choose panels for course visits; professional fallback shows a link to the course request)

- Course page: `CourseProgress` (bar, planned/completed/remaining/cancelled, status, next visit, total), dates list linking to visits, and actions — patient: Cancel course (ConfirmAction), Choose another professional (when queue visits exist); admin: Offer course; professional before acceptance: `CourseRequestCard` from `provider_requests` rows, or "This request is no longer open."
- [ ] Steps: implement → typecheck, lint, `npm.cmd test` → commit `feat: care course pages and request cards`.

### Task 10: Demo data, Neon and browser tests

**Files:** Modify `scripts/neon-seed-care.mjs` (one accepted 4-visit course, first visit completed); Modify `tests/integration/neon-care-workflows.mjs` (request, accept, cancel-one, progress); Create `tests/e2e/care-courses.spec.ts` (patient books a course with the demo nurse → professional accepts the course → patient sees 0 of N done, Not Started; professional tries a single visit → course card shown).
- [ ] Steps: write → typecheck, lint → commit `test: care course seed, integration and browser coverage` (run on the Neon development branch).

### Task 11: Documents and checks

**Files:** Modify `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`, `docs/DECISIONS.md` (care courses now in scope, overriding the earlier deferral)
- [ ] Steps: update with evidence that actually ran → typecheck, lint, `npm.cmd test`, build → commit `docs: record care courses progress and evidence`.
