# Official verification: CNIC, police certificate and council registration

Status: approved by the owner · 22 November 2026 · roadmap item 1.2 (beyond SRS v1.0;
deepens FR-009 – FR-014 credential verification)

## Why
Families let a professional into their home only if CareAtHome has really checked who they are and
that they may practise. A free-text "credential" upload is not enough for real users in Pakistan:
the care team needs the CNIC, a recent police character certificate and the council registration, and
must notice when any of them lapses.

## Goals
- Each professional sees a checklist of the documents their profession needs, with the status of each.
- Administrators review document by document (accept, or ask for a new copy with a reason), check the
  registration number on the council's register, and can approve only when everything is in order.
- Expiring documents are reminded 30 and 7 days ahead; on expiry the professional drops out of new
  bookings and administrators are told.
- Patients see that a professional's ID, police certificate and licence were checked.

## Non-goals (for now)
- Automatic identity checks (NADRA Verisys or a licensed KYC vendor), reading documents automatically,
  selfie or face matching, reference checks. Option 3; can plug in later.
- Online verification of police certificates (no national register).

## Anti-goals
- A professional renewing a document must not lose existing or new visits while the old one is still
  valid.
- CNIC and registration numbers must never be visible to patients or other professionals.

## Approaches
1. **A checklist with a slot per document (chosen by the owner):** typed documents with their own
   review status; per-item accept / new copy; registration checks; approval gated on a complete list;
   a daily job for reminders.
2. Today's single upload list plus a type dropdown and a one-time approval checklist: less work, but a
   bad photo sends back the whole application and the professional cannot see which item is wrong.
3. Automatic checks through NADRA Verisys or a KYC vendor: strongest, but needs a contract and per-check
   fees. Later, on top of 1.

## The agreed checklist (owner-approved)
| Item | Nurse | Physiotherapist | Date rule |
|---|---|---|---|
| CNIC front | required | required | expiry date, or "lifetime CNIC" |
| CNIC back | required | required | same as front |
| Police character certificate | required | required | issued within the last 12 months; counts as expiring 12 months after issue |
| PNMC licence | required | — | expiry date printed on the licence |
| Degree | — | required | no expiry |
| AHPC registration certificate | — | required | expiry date if printed, otherwise none |
| Other supporting document | optional | optional | optional expiry; never counts toward the checklist |

Plus registration details: the CNIC number (13 digits, shown as 12345-1234567-1) and the council
registration number (PNMC for nurses, AHPC for physiotherapists).

## Behaviour

### For the professional (Profile → Verification)
- A "Registration details" form: CNIC number and council registration number. Their own view shows
  the CNIC masked (`•••••-•••4567-1`).
- A checklist row per required item with its status:
  *Missing · Waiting for review · Accepted (expires 12 Mar 2027) · Needs a new copy — "<admin's
  reason>" · Expiring soon (within 30 days) · Expired*, and an *Upload* button for that item.
- The upload form asks only for the date that item needs (expiry, issue date, or nothing; a "Lifetime
  CNIC" tick for CNICs). Files stay PDF, JPEG or PNG up to 5 MB, stored privately as today.
- A new upload of an item replaces it on the checklist; until the new one is accepted, the previous
  accepted copy keeps counting while it is valid (renewals never interrupt visits).
- Notifications: "Please upload a new copy of your CNIC (front): <reason>", expiry reminders (below).

### For administrators (Professionals review)
- Per professional: the registration details in full (each view is audited), a **Check on PNMC**
  link to the public PNMC register (online.pnmc.gov.pk, look-up by CNIC) next to the number, and two
  ticks: *Registration number checked on the council register* and *CNIC number matches the CNIC
  photos*.
- Each checklist item: open the document, *Accept*, or *Ask for a new copy* with a required reason.
- *Approve* works only when every required item has an accepted, current copy and both ticks are done;
  otherwise the database refuses with "Complete profile, service, accepted documents and registration
  checks required".
- If a professional changes their CNIC or registration number later, the matching tick is cleared
  and administrators are notified; they stay Verified, but drop out of new bookings until it is
  ticked again.
- The "Review professionals (N waiting)" count also includes verified professionals with a document
  waiting for review.

### Expiry
- A daily job (08:00 Karachi time) sends the professional "Your police certificate expires on 12 Dec
  2026. Upload a new one to keep receiving new visits." at 30 and at 7 days, and on expiry "Your police
  certificate has expired. Upload a new one to receive new visits again." Administrators get "Sara
  Ahmed's police certificate has expired". Each message is sent once per document and stage, and a
  missed day is caught up the next day.
- From the expiry date, the professional is not offered for new visits or courses (already confirmed
  visits stay, as today). This replaces today's single-credential rule; the existing *Enforce credential
  expiry* setting still switches the document check off.

### For patients
- Search cards and profiles of fully checked professionals show **"ID, police certificate and PNMC
  licence checked"** (or "… degree and AHPC registration checked" for physiotherapists).

### Privacy
- The privacy notice lists the CNIC, police certificate and council documents among what professionals
  provide, visible only to the professional and administrators, with administrator views recorded.

## Design (migration `026_official_verification.sql`)
- `credentials`: `kind` (`cnic_front`, `cnic_back`, `police_certificate`, `pnmc_licence`, `degree`,
  `ahpc_certificate`, `other`; existing rows become `other`), `issued_on`, `review_status` (`Waiting`,
  `Accepted`, `Needs new copy`; existing reviewed rows `Accepted`), `review_note`; `expires_on` becomes
  optional where the table above allows.
- `provider_registration` (private, read through functions): `provider_id`, `cnic`, `council`,
  `registration_number`, `number_checked_at/by`, `cnic_checked_at/by`.
- Functions: `register_document(p_path, p_kind, p_expiry, p_issued, p_label)` (the old
  `register_credential` stays as an "other document" wrapper), `save_registration(p_cnic, p_number)`,
  `my_registration()`, `registration_for(p_provider)` (administrators, audited),
  `review_document(p_credential, p_accept, p_note)`, `check_registration(p_provider, p_item,
  p_checked)`, `verification_checklist(p_provider)` (the professional or administrators);
  `private.documents_complete(p_provider, p_on)`; `private.verification_reminders()` for the daily job.
- Changed: `private.eligible` (the document rule above), `verify_provider` (approval rule),
  `discover_providers` (returns `documents_checked`).
- Daily job: `GET /api/cron/daily`, protected by a `CRON_SECRET`, scheduled in `vercel.json`; it runs
  the reminders through the existing restricted authentication database role.

## Tasks
1. Database: migration 026 and PGlite tests (checklist per profession and status; date rules; renewals
   keep eligibility; per-item review and notifications; registration masking, audit and ticks; ticks
   cleared on change; approval gate; eligibility on expiry; reminders at 30 / 7 / expired, once each;
   search flag). Test helpers create fully checked professionals.
2. App: upload form by item, checklist and registration form in the profile, administrator review
   with ticks and the PNMC link, search badge, daily job route and schedule, privacy text; unit tests;
   demo seed upgrade; Playwright spec; checks; docs.

## Builder's calls
- PNMC link: `https://online.pnmc.gov.pk/` (public look-up by CNIC). **No AHPC link yet**: I could not
  find the official AHPC register page; the review shows "Check on the AHPC portal" as text until the
  owner confirms the address.
- CNIC input accepts digits with or without dashes and is stored as `12345-1234567-1`; registration
  numbers 3 – 40 letters, digits, spaces, `/` or `-`.
- The demo seed gives the demo professional synthetic documents and registration and accepts them, so
  the demo keeps working after the migration.
- The daily job needs a `CRON_SECRET` in Vercel (owner step); without it the route refuses to run.
- Professionals verified before this change stay Verified, but are not offered for new visits until
  their checklist is complete; the migration sends each of them one notification saying what to
  upload. Already confirmed visits are untouched.
- An administrator can also ask for a new copy of an already accepted document (e.g. a forgery found
  later); it then stops counting at once.
- Reminders and expiry alerts are only for Verified professionals; dates are Karachi dates.

## As built (differences found while building)
- CNIC numbers are unique across professionals ("This CNIC is already registered to another
  professional").
- Administrators review one professional at a time on `/dashboard/providers/<id>`; the list shows
  checklist progress, and a *Needs review* filter covers pending applications and documents waiting.
- The registration form asks for both the CNIC and the council number on every save (the stored CNIC
  is only shown masked, so it cannot be pre-filled).
- Database `date` values arrive as JavaScript `Date` objects; the screens read them with one helper
  (the older "Expires …" lines that printed them directly were replaced).
- Older callers of `register_credential` now upload "other" supporting documents.
