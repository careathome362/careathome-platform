# Visit Safety Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Check-in and check-out locations with flags for the care team, a one-tap SOS for both sides of a visit, and patient emergency contacts.

**Architecture:** Migration `025_visit_safety.sql` adds positions, checks, contacts and SOS reports behind security-definer functions; small client components read the phone's position (10 s) before submitting existing server actions; SOS and home location use direct server actions so the result shows in place.

**Tech Stack:** PostgreSQL (PGlite in tests), Next.js 16 server actions, React 19, TypeScript, Vitest, browser Geolocation API.

**Spec:** `docs/design/2026-11-22-visit-safety.md`

## Global Constraints
- Branch `feat/visit-safety` on top of `feat/gender-preference` (migrations 018 – 024).
- Flag, never block: a missing or far position never stops Start, Finish or SOS.
- Radius 500 m; accuracy allowance capped at 500 m (`far` when `distance_m - least(coalesce(accuracy_m,0),500) > 500`); wait 10 s; SOS window `starts_at - 1 h` to `ends_at + 2 h`, statuses Confirmed / In Progress / Completed; SOS de-duplication 10 min per person per visit; at most 2 emergency contacts.
- Errors exactly: `Location must be a valid position`, `SOS is available from 1 hour before to 2 hours after the visit`, `Add up to 2 emergency contacts`, `Check the emergency contact details`, `Not permitted`.
- Administrator notifications: `Visit started 2.1 km from the address · <professional> · <area>` (and `finished`), `Visit started without location · <professional> · <area>`, `SOS: <name> needs help on a visit in <area>`. Sender: `SOS alert sent to the care team`.
- Audit actions: `sos_raised`, `emergency_contacts_viewed`.
- Same address = equal after `lower(trim(...))`.

## Review Focus
1. A patient reading checks never receives coordinates or distances (Task 1 test).
2. A professional cannot read emergency contacts before sending an SOS on that visit, nor for another visit (Task 1 test).
3. Start still succeeds when location is refused, and the check is flagged `no_location` (Task 1 test; Task 3 client timeout).
4. A double-tapped SOS creates one report (Task 1 test).
5. A visit with no pin records the position without a flag or notification (Task 1 test).

---

### Task 1: Safety storage, rules and functions
**Files:** Create `database/migrations/025_visit_safety.sql`, `tests/db/safety.test.ts`
**Produces:** columns `patient_profiles.home_lat/home_lng/home_accuracy_m/home_located_at`, `bookings.visit_lat/visit_lng`, `concern_reports.sos/lat/lng`; tables `visit_checks`, `emergency_contacts`; `private.distance_m(double precision×4) returns double precision`; `save_home_location(p_lat, p_lng, p_accuracy)`, `clear_home_location()`; `save_emergency_contact(p_position int, p_name text, p_relationship text, p_phone text, p_delete boolean default false)`; `emergency_contacts_for(p_booking uuid) returns table(position int, name text, relationship text, phone text)`; `visit_checks_for(p_booking uuid) returns table(kind text, checked_at timestamptz, lat double precision, lng double precision, accuracy_m double precision, distance_m double precision, flag text)` (patient: lat/lng/accuracy/distance/flag null); `raise_sos(p_booking uuid, p_lat double precision default null, p_lng double precision default null) returns uuid`; `start_visit(p_booking, p_lat default null, p_lng default null, p_accuracy default null)`; `complete_visit(..., p_lat, p_lng, p_accuracy)`; `request_booking(..., p_lat, p_lng)` and `request_course(..., p_lat, p_lng)` copy the home spot.
- [ ] Failing tests: distance; far / no_location / unpinned checks and admin notifications; role views of checks; pin copying on request and back-fill on saving a home spot; SOS window, roles, de-duplication, admin alerts, no daily-limit count, queue order (SOS first); contacts limit, validation, visibility (patient, admin, professional only after own SOS) with audit → implement → `npx.cmd vitest run tests/db` PASS → commit `feat(db): visit check-ins, SOS and emergency contacts`.

### Task 2: Actions, data access and helpers
**Files:** Create `src/modules/safety/location.ts` (`Position`, `readPosition(timeoutMs = 10000): Promise<Position | null>`, `distanceLabel(m: number): string`, `positionSchema`), `src/modules/safety/actions.ts` (`raiseSos`, `saveHomeLocation`, `clearHomeLocation`), `tests/unit/safety.test.ts`; Modify `action-definitions.ts` (start/complete optional `p_lat`, `p_lng`, `p_accuracy`; op `emergency_contact`), `action-errors.ts`, `data-client.ts` (new functions; `emergency_contacts_for`, `visit_checks_for` as rows), `bookings/validation.ts` and `courses/validation.ts` (optional `lat`, `lng`), `bookings/actions.ts`, `courses/actions.ts`, `care/types.ts` (`VisitCheck`, `EmergencyContact`).
- [ ] Failing schema / label / message / data-client tests → implement → `npx.cmd vitest run tests/unit` PASS → commit `feat: safety actions and location helpers`.

### Task 3: Screens
**Files:** Create `src/components/located-action-form.tsx`, `src/components/sos-button.tsx`, `src/components/home-location.tsx`, `src/components/visit-checks.tsx`; Modify visit page, patient profile screen (home location, emergency contacts), booking wizard (location button, review nudge), concerns screen and detail (SOS label and position link), privacy page, `next.config.ts` (`geolocation=(self)`).
- [ ] Implement → typecheck, lint, `npm.cmd test`, build → commit `feat: visit check-in, SOS and emergency contacts screens`.

### Task 4: Browser test and documents
**Files:** Create `tests/e2e/safety.spec.ts`; Modify `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`, roadmap.
- [ ] Browser test (Neon branch): patient saves an emergency contact; an admin sees an SOS from a visit at the top of Concerns. Docs → checks → commit `docs: record visit safety progress and evidence`.
