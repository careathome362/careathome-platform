# Premium phase 4: admin console and brand set (17 Dec 2026)

Plan: "CareAtHome premium UI/UX plan" items B8 and B7. B9 (family access) is outside the SRS and lets a
second person see a patient's care, so it waits for supervisor approval, like B4 live tracking.

## B8 Admin console (administrators only)
- **Search everything**: a search box in the admin top bar (press `/` from anywhere) and a
  `/dashboard/search` page. Finds professionals, people (name or email), visits (area, patient or the
  first characters of the visit id), support conversations and concerns; up to 8 of each, each linking
  to its page. Two to 100 characters. Every search is written to the audit log.
- **Last 8 weeks** on the admin home: visits requested, paid revenue and new accounts this week against
  the week before (rolling seven-day weeks ending now), with sparklines, and weekly bars of requested
  against completed visits. Helpers: `src/modules/admin/stats.ts`.
- **Visit filters**: search (area, address or id prefix), service, from and to dates (in the service
  time zone), a match count and "Clear filters". They combine with the status tabs.
- **Bulk support**: status tabs with counts, a checkbox per conversation, "Select all shown", and one
  action to set Open, In review or Resolved for up to 100 at a time. Each change is audited.
- **Mark all as read** on notifications, for every role.
- Data: migration 045 (`admin_search`, `admin_bulk_support_status`, `mark_all_notifications_read`).

## B7 Brand set
- Three calm illustrations in the app's own colours (`src/components/brand-art.tsx`): home nursing,
  physiotherapy and a welcome scene. No faces, no stock photos; decorative only (`aria-hidden`), with
  dark-mode colours.
- Shown at the top of each service card and beside the sign-in form on wide screens.

## Checks
Typecheck, zero-warning lint, 551 unit and database tests, the new `tests/e2e/admin-console.spec.ts`
(with an accessibility scan of the search page) and the existing admin, layout, accessibility,
appearance, workspace, public and payments browser tests.
