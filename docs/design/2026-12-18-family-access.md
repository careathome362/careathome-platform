# Family access (B9), 18 Dec 2026

Approved by the supervisor on 17/12/2026 ("build professionally").

## How it works

- **Patient** (Family in the menu): invites up to 5 people by email, with a name, a relationship and
  one of two levels. They can change the level or remove anyone at any time; removal takes effect at once.
  - *Visits and updates*: upcoming and past visits (service, time, area, professional, status), live
    tracking, and notifications when a visit is confirmed, the professional sets off, it starts,
    finishes or is cancelled.
  - *Visits, updates and care notes*: the above plus the professional's observations and patient report.
- **Family member**: signs in (or creates a free account) with the invited email, accepts under Family,
  and opens the person's care page. They can stop following at any time.

## Privacy

- Family members never see the address (only the area), payments, chat, documents, emergency contacts
  or wellbeing check-ins, and cannot book, cancel or change anything.
- Invitations are matched to a verified email only. Links live in `private.family_links`, reachable only
  through checked functions (`invite_family`, `accept_family`, `set_family_level`, `remove_family`,
  `my_family`, `family_i_follow`, `family_visits`, `family_notes`). Every change is in the audit log.
- Deleting either account removes the link.

## Not in this version

Booking or paying on someone's behalf, and adding family links to the "Download my data" export,
are possible follow-ups.

Migration: `051_family_access.sql`. Tests: `tests/db/family-access.test.ts`, `tests/e2e/family-access.spec.ts`.
