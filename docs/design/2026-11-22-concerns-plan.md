# Complaints and Reports Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Patients and professionals report concerns about visits, courses and chats; administrators triage them with safety first.

**Architecture:** Migration `023_concerns.sql` adds reports and admin notes with row rules and security-definer actions; screens add a report form, "Your reports" and an admin Concerns section with an audited reported-chat view.

**Tech Stack:** PostgreSQL (PGlite in tests), Next.js 16 server actions, TypeScript, Vitest.

**Spec:** `docs/design/2026-11-22-concerns.md`

## Global Constraints
- Branch `feat/concerns` on top of `feat/chat` (migrations 018 – 022).
- Categories exactly: `Safety concern`, `Professional conduct`, `Service quality`, `Payment`, `Privacy`, `Inappropriate message`, `Other`. Statuses: `Open`, `In review`, `Resolved`, `Dismissed`.
- Errors exactly: `Choose a category and describe the concern in 10 to 2,000 characters`, `You can report at most 5 concerns a day`, `You can only report visits, courses or chats you are part of`, `Invalid status change`, `An outcome note is required`, `Not permitted`.
- Notifications: reporter `We received your report`; status change `Update on your report: <status>`; administrators (urgent only) `Urgent safety concern reported`.
- Audit actions: `concern_reported`, `concern_updated`, `concern_note_added`, `reported_chat_viewed`.

## Review Focus
1. The reported professional cannot read the report or learn the reporter (Task 1 test).
2. A report about a chat the reporter was never part of is refused (Task 1 test).
3. Closing without an outcome note is refused (Task 1 test).
4. Opening a reported chat always leaves an audit row, even when it has no messages (Task 1 test).
5. A long description in Urdu displays without breaking the admin layout (Task 3: `dir="auto"`, wrapping).

---

### Task 1: Concern storage, rules and actions
**Files:** Create `database/migrations/023_concerns.sql`, `tests/db/concerns.test.ts`
**Produces:** tables `concern_reports`, `concern_notes`; `report_concern(p_category text, p_description text, p_booking uuid default null, p_course uuid default null, p_thread uuid default null) returns uuid`; `update_concern(p_report uuid, p_status text, p_outcome text default null)`; `add_concern_note(p_report uuid, p_body text) returns uuid`; `reported_chat(p_report uuid) returns table(sender_name text, body text, created_at timestamptz)`.
- [ ] Failing tests: patient and accepted professional report a visit; a stranger's visit, course or chat is refused; the reported professional and other users cannot read the report; safety concerns are urgent and notify every administrator; receipt notification; description and category rules; 5 per day limit; status flow and outcome rule with reporter notifications; notes administrator-only; reported chat readable by administrators only for that report, audited → implement → `npx.cmd vitest run tests/db` PASS → commit `feat(db): concern reports with safety-first triage`.

### Task 2: Actions and data access
**Files:** Modify `src/modules/care/action-definitions.ts` (ops `report_concern`, `update_concern`, `concern_note`), `src/modules/care/action-errors.ts`, `src/lib/database/data-client.ts` (tables `concern_reports`, `concern_notes`; functions `report_concern`, `update_concern`, `add_concern_note`, `reported_chat` (rows)), `src/modules/care/types.ts` (`ConcernReport`); Create `src/modules/concerns/categories.ts` (`concernCategories`, `concernStatuses`), `tests/unit/concerns.test.ts`
- [ ] Failing schema / message / data-client tests → implement → `npx.cmd vitest run tests/unit` PASS → commit `feat: concern actions`.

### Task 3: Screens
**Files:** Create `src/components/report-concern.tsx`, `src/modules/care/screens/concerns.tsx`, `src/app/dashboard/concerns/[id]/page.tsx`; Modify visit page, course page, `src/components/chat-panel.tsx` (report link below the form rendered by the page), Help & support screen ("Your reports"), registry and menu (`Concerns`, administrators)
- `ReportConcern({ booking?, course?, thread?, back, label })`: disclosure with category select, description, Rescue 1122 note, op `report_concern`.
- Admin list: urgent first then newest; status/category filters; detail page with targets, outcome form (`update_concern`), notes (`concern_note`), reported chat transcript when `thread_id` is set.
- [ ] Implement → typecheck, lint, `npm.cmd test`, build → commit `feat: report a concern and the admin concerns queue`.

### Task 4: Browser test and documents
**Files:** Create `tests/e2e/concerns.spec.ts`; Modify `docs/PROGRESS.md`, `docs/TEST_RESULTS.md`, `docs/REQUIREMENTS_MATRIX.md`
- [ ] Browser test (Neon branch): patient reports a safety concern on a visit; admin sees it first in Concerns, resolves it with an outcome; patient sees the outcome. Docs → checks → commit `docs: record concerns progress and evidence`.
