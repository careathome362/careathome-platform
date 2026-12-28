# Current progress

## Required mobile number — December 28 (branch `feat/required-mobile`, migration 061)

- Supervisor-approved: everyone gives an active mobile number with their email at sign-up (email codes, no
  SMS cost); an email or number already in use opens no new account; older and Google accounts are asked once.
- Visit contact number, Call buttons for the visit's professional and patient (from acceptance to a day
  after), admin numbers with call links, search by number and "Free this number". See `docs/PHONE_SIGN_IN.md`.

## Phone number sign-up and SMS codes — December 24 (branch `feat/phone-sign-in`, migration 059)

- Sign up with email, mobile or both; one number or email opens one account; codes by email or SMS, picked by
  the person, with an instant "send to my email instead" when SMS fails.
- Administrator **Settings > SMS codes**: textbee senders from your own SIM, one-step Active/Backup switch,
  automatic failover and pause, test SMS, daily limit and today's numbers.
- Extras: SMS can't approve admin actions, optional bot check, sign-in alerts, Android one-tap code fill,
  mobile number in Settings, professionals need a verified mobile before approval. See `docs/PHONE_SIGN_IN.md`.

## Google Play ready — December 22 (branch `feat/play-store`)

- The Android build signs the Play Store bundle with the owner's upload key (GitHub secrets), numbers every build
  higher, and takes the web address and app ID from repository variables (`ANDROID_HOST`, `ANDROID_APP_ID`), so
  the new domain needs no code change. App name is now "CareAtHome" (was "CareAtHome Demo").
- Sign-up in live mode: consent text no longer asks for made-up details; real email placeholder.
- `docs/PLAY_STORE.md`: step-by-step publishing, store listing text, content rating, health declaration and Data
  safety answers; store screenshots, feature graphic and icon made from the app.

## Pre-launch safety net and phone round — December 19 (branch `feat/prelaunch`)

- **Backups:** the daily backup now restores itself into a throwaway database and compares every table's rows
  before it is stored; a new monthly **Restore drill** workflow decrypts and restores the newest stored backup
  without touching Neon. Simple switch-on steps in `docs/BACKUP.md` (two secrets and one variable).
- **Error alerts:** an email to `ALERT_EMAIL` when a page, action, screen, the daily job or the database check
  fails. No personal data in alerts, no database use, at most one email per 15 minutes per server.
  The uptime workflow takes the address from `SERVICE_ORIGIN` and checks the database only when
  `CHECK_DATABASE=true`, so the free Neon hours are kept. Steps in `docs/MONITORING.md`.
- **Phone round:** every screen for every role checked at 360 px (small Android). No sideways scrolling anywhere.
  Fixed: tab bar labels ("Professionals" spilled out), notifications (title ran into the date, tiny text),
  password and photo rows in Settings, the fingerprint button text, admin visit cards (long status and Assign
  button were cut off), review date running into its link, help questions (small text and tap area), sign-in
  links (three cramped columns), and the service price now typed in rupees instead of paisa.
  New error screens say the team has been told; a last-resort error screen was added.
- **Docs:** README rewritten for launch; this file, the launch checklist and the roadmap updated.

## December 16–18 summary (all merged except `feat/launch-ready`)

- Premium redesign ("calm precision"), easy-use screens, live visit tracking (050), family access (051),
  scheduled commission + passkeys for everyone + faster installable app (052), commission code fix (053),
  security fixes for family access (054).
- Direct wallet payments with commission dues and automatic pause (055); supplies used in visits, one bill,
  no commission on supplies (056).
- Launch finishing (057, `feat/launch-ready`): data export and erasure cover the new features; abuse limits;
  live mode switch (`NEXT_PUBLIC_APP_MODE=live`), robots.txt and sitemap; outdated demo texts fixed.
  Next steps: `docs/LAUNCH_CHECKLIST.md`.

## Urdu removed — December 16 (branch `chore/remove-urdu`, not deployed)

- The SRS does not ask for Urdu, so the app is now English only. Removed: the Urdu wording file, the اردو/English switch (public header, workspace top bar, account menu), right-to-left styles, the Noto Nastaliq Urdu font package, the language cookie and browser-language detection, Urdu security-code and notification emails, the translation export script and review sheet, and the Urdu tests and design notes.
- The English wording stays in `src/i18n/messages/en.ts`, read by `t()`; the lines that only existed to translate database text into Urdu (236) are gone, and the wording is now bundled once instead of sent with every page.
- Migration `041_remove_language.sql` drops `profiles.language`, `set_language()` and the language column of `claim_emails()`. Run `npm run db:migrate` after merging.
- Older entries below mention Urdu as it was at the time.

## SRS alignment evidence — December 15 (branch `feat/srs-alignment`, not deployed)

- **Tests for requirements that had code but no recorded test:** `tests/db/srs-evidence.test.ts` (33 database checks) and `tests/unit/srs-evidence.test.ts` (8 checks) cover FR-003, 011, 017, 019, 020, 021, 025, 026, 028, 029, 030, 032, 046, 047, 058, 060, 062, 063, 077, 078, 079, 081 and NFR-002, 005, 006, 008, 017. All pass. No application code changed.
- **SRS §10.2:** re-application after rejection and reinstatement after suspension already worked; now tested.
- **Backups (NFR-016):** encrypted daily backup workflow, off until the owner adds two secrets and a variable (`docs/BACKUP.md`).
- **Approval record:** `docs/SRS_DECISIONS.md` answers the SRS open issues OI-01 to OI-12 and lists the differences from the SRS for the supervisor. The owner chose to keep the extra features and ask for approval.
- **Requirement matrix:** header repaired, and statuses updated only for checks that ran.
- Still open: the Section 11 acceptance walkthrough with the client and supervisor, Firefox and real-iPhone checks, a load test against the live site (`npm run test:capacity`), SMS (optional), and switching on the AI summary once a key and consent exist.

## Remaining SRS work, including optional items — December 9 (live)

Released to master (`release/srs-complete`) and the live site. Migrations 036–039 applied to the live database
after a verified backup (`C:\Users\hasee\Documents\careathome-backups`, restore-tested). Decisions only the
client can make are in [CLIENT_DECISIONS.md](CLIENT_DECISIONS.md).

- **Suggested professionals (FR-048, FR-049, BR-009):** the administrator's offer panel ranks eligible professionals
  out of 100 (patient preference, continuity, rating, experience, documents, workload) and shows why.
- **AI-written summaries (FR-056 – FR-058, FR-063):** Claude writes the summary from de-identified visit notes,
  clearly labelled on screen and in the PDF; on any failure the template summary stays. Off until
  `CARE_SUMMARY_ADAPTER=claude` and `ANTHROPIC_API_KEY` are set.
- **Phone notifications (FR-076):** web push with a per-device switch in Settings; payload has the title only.
  Keys are set in Vercel. SMS is not built (needs a paid provider).
- **Doctor and platform owner (SRS 2.3, UC-09, UC-17, FR-080):** administrators change a fresh account's role
  (password and email code); patients share reviewed reports with a doctor for up to 30 days and can revoke;
  owners see totals only.
- **Checks:** 422 unit and database tests, typecheck, lint, production build; WCAG 2 AA scans of every main screen
  for every role in light and dark; Chrome 15/15 browser journeys on a local PostgreSQL 18 copy; WebKit 8/15
  (see the matrix). Fixed: faint count in the selected visit filter, star rating role, a possible endless
  refresh when a browser refuses the language cookie, and the migration runner for new enum values.

## Moved to the client's accounts (careathome362) — December 4–7 (live)

- Code: GitHub `careathome362/careathome-platform`, `master` at `b08b3e5` (pre-handover fixes and open requests merged). Migrations 030–035 were first applied to the old database after a backup branch.
- Database: the old project could not be transferred, so it was copied (pg_dump/pg_restore, PostgreSQL 18) into a new Neon project on careathome362 (`plain-mountain-78618814`, branch `production`, endpoint `ep-damp-dew-bi1ll1oi`, database `careathome`). All 61 tables and 176 functions matched; runtime roles got new passwords. `database/neon-target.json` and the operational scripts now approve only this host.
- Website: new Vercel project `careathome-platform` (team careathome1), Git-linked to `master`, live at https://careathome-platform-rouge.vercel.app. The old project's settings were unreadable ("Sensitive"), so `BETTER_AUTH_SECRET`, `CRON_SECRET` and `OPS_HEALTH_TOKEN` are new: everyone signs in again, and older encrypted demo-inbox entries cannot be read.
- Email: Gmail sending from careathome362@gmail.com (App password); a real sign-up code was received.
- Storage: Neon Object Storage, private bucket `credentials` on the new branch; upload/read/delete checked. Earlier synthetic document files were not copied (their records remain).
- Administrator: careathome362@gmail.com is an active administrator (with the demo administrator).
- Still open: switch off the old project on the personal Vercel and, later, the personal Neon project; a custom domain; payments merchant accounts; Google sign-in keys.

## Open requests with price offers — November 28 (branch, not deployed)

Branch `feat/open-requests` (on `feat/pre-handover-fixes`), migrations 031–035, applied to the `release-test` copy only. Owner-approved design: [docs/design/2026-11-28-open-requests.md](design/2026-11-28-open-requests.md); plan: [docs/design/2026-11-28-open-requests-plan.md](design/2026-11-28-open-requests-plan.md). Test evidence: [TEST_RESULTS.md](TEST_RESULTS.md).

- **Open requests:** the patient posts a visit with their own price (70–150% of the standard price, in Rs 100 steps). Matching professionals nearby are told at once (in the app, and at most one email per 15 minutes) without seeing the address, and accept the price or offer their own with a short note. The patient chooses and the visit is confirmed at once — no administrator approval, everything recorded. A request needs 2 hours' notice, stays open 60 minutes and disappears once confirmed; with no deal the patient posts again or hands it to the care team.
- **Private requests** to one professional stay, with the same short timing; the professional accepts, declines or offers a price of their own, which the patient can choose.
- **Cancellations** always need a reason. Patients cancel free until 6 hours before; later, 20% of an online payment goes to the professional. A professional who cancels sends the request straight back out to others (under 70 minutes before, to the care team's urgent queue); cancelling under 12 hours before is a strike, and 3 strikes in 30 days pause new requests for 7 days. "Unsafe location" never counts and alerts administrators.
- **Administrators:** a Live requests board (open requests, deals, agreed price against standard, cancellations, reliability with Lift pause) and the policy numbers in Settings (password and emailed code).
- **Email:** notification emails now go out within seconds of an action (migration 031); the daily job also sends visit reminders and tidies lapsed requests.
- **Found and fixed in the final review and browser tests:** a visit re-opened by a professional's cancellation can be paid again, and a checkout started before the cancellation can no longer complete (migration 035); the patient now sees and can choose a professional's counter-offer on a private request; choosing "Let the care team choose" before the list of free professionals loads is no longer reset to "Get offers".
- **Not done:** the live release (planned as one combined release with the pre-handover fixes, after the accounts move to the client); Safepay card checkout still allows one checkout per visit (it is not live yet), so a visit re-opened after a card payment would need the care team.

## Pre-handover fixes — November 28 (branch, not deployed)

- Lighter chat refresh (about 70–85% fewer server calls from open chats) and a 30-minute new-version check.
- Security fix: migration 030 stops the old payment-simulation call from revealing another patient's payment.
- The four Neon integration suites match the new rules again and pass on `release-test`.
- Release plan: one combined release on the client's accounts after the account move (back up, migrate 030, merge). Details: [TEST_RESULTS.md](TEST_RESULTS.md).

## Released — November 27 (live, b25b0bc)

- Live database (`development`) backed up to the Neon branch `backup-before-release`, then migrations 018–029 applied in 12 seconds. Pull request #6 merged; the live site reported `b25b0bc` about a minute later.
- Owner-approved live data changes (synthetic accounts only): 23 synthetic test administrators switched off (not deleted), leaving `admin@careathome.test` as the only active administrator; the demo nurse got a synthetic document checklist (records only, no file bytes), availability to 26 May 2027 and gender Female.
- `CRON_SECRET` is set in Vercel Production; Google sign-in stays hidden until its keys are added.
- Still open: a signed-in check and a real document upload on the live site (owner); invite a real-email administrator (the demo administrator's codes go to the database inbox); update the Neon integration suites to the new rules; delete the `release-test` Neon branch when no longer needed; decide whether the GitHub repository should be private.

## Release rehearsal — November 25–27

- Migrations 018–029 applied cleanly to `release-test`, a Neon copy of the live database, and the whole app was tested against it. Details: [TEST_RESULTS.md](TEST_RESULTS.md).
- Fixed: on phones, the account menu's Display row had no button. Out-of-date browser tests were updated for the redesign and the new rules; test fixtures now switch off the synthetic administrators they create.
- Found in the live data and needed at release: 24 active administrators (all synthetic test leftovers, while migration 018 allows 3); 6 verified professionals without the documents migration 026 requires, including the demo nurse, so they cannot take new visits until documents are uploaded and accepted; the demo nurse's availability ends on 13 January 2027; her gender is not set.
- Next step: the owner creates the `backup-before-release` Neon branch, then decides how to handle the administrators and the demo nurse on live before migrating `development` and merging.

## Security review and alignment check — November 24 (branch, not deployed)

- **Security review** of everything since the October release: four issues fixed (passkey setup on a half-finished sign-in, Google trusted-provider linking, Google skipping an authenticator app, demonstration checkout under live payments). Details: [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
- **Alignment check** (`tests/e2e/layout.spec.ts`): every public, patient, professional and administrator page at 375, 768 and 1280 px, English and Urdu, checked for sideways scrolling and content off the screen, with screenshots reviewed. Fixes: tables become labelled cards on phones (payments, users, audit), visit and concern filters become one swipeable row on phones, compact install sheet on phones, larger detail/history/list text, plain administrator page titles, shorter account-number example.

## Easy, secure sign-in — November 24 (branch, not deployed)

Branch `feat/easy-sign-in` (on `feat/premium-redesign`). Design: [docs/design/2026-11-24-easy-secure-sign-in.md](design/2026-11-24-easy-secure-sign-in.md); plan: [docs/design/2026-11-24-easy-secure-sign-in-plan.md](design/2026-11-24-easy-secure-sign-in-plan.md). Chosen after researching comparable apps (Zocdoc, Care.com, oladoc, Practo), NIST SP 800-63B-4 and PTA code-scam warnings.

- **Continue with Google** on sign-in and create-account (shown once the owner adds a Google OAuth key). Signing in never creates an account; creating one fixes the chosen role (patient or family member, or nurse/physiotherapist) in a signed 10-minute cookie. Google links only to accounts whose email is already confirmed; administrators are refused.
- **Fingerprint or face (passkeys)** through the official Better Auth plugin (migration 029, `identity_passkeys`, sign-in service only). A one-time card after sign-in offers it; Settings lists, adds and removes them; adding needs a sign-in from the last 10 minutes and sends an email notice.
- Google and passkey sign-ins skip the email code; email and password is unchanged; administrators keep password, email code and authenticator.
- **Photo account menu:** the Google photo (or initials) at the top of every workspace screen opens a Google-style card — Manage your account, profile, language, display, help and sign out; phone top bar is page name · notifications · photo.
- **Settings → Sign-in and security:** Google connect/disconnect (disconnect refused without a password), passkeys, password (or set one by email), initials instead of photo. Privacy notice updated.
- Owner setup still needed: a Google Cloud OAuth client and `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in the env files and Vercel (see LOCAL_RUNBOOK.md).

## Premium redesign and local review mode — November 23 (branch, not deployed)

Branch `feat/premium-redesign` (on `chore/local-review`, on `feat/payments`). Design: [docs/design/2026-11-23-premium-redesign.md](design/2026-11-23-premium-redesign.md); standard for new screens: [DESIGN_SYSTEM.md](DESIGN_SYSTEM.md).

- **Local review mode** (`chore/local-review`): the whole app runs on this computer with a local PostgreSQL, the demo accounts and sample visits, without a Neon branch. Development only; refused on Vercel and in production builds. See [LOCAL_RUNBOOK.md](LOCAL_RUNBOOK.md).
- **Frame:** page name in the top bar; sidebar fits short screens with sign-out always visible; phone tab bar per role with More; install sheet never on the first screen.
- **Homes:** patient — next visit first (time in plain words, verified professional, address, Pay / Open visit / Message), visits waiting for a professional, care course progress, coming up; professional ("Today") — requests waiting for a reply, next patient with name, address and Directions, coming up, earnings; administrator — "Needs attention" (SOS, concerns, visits needing a professional, reviews, payouts, support) and the service at a glance.
- **Visit page:** one message at a time, status card with a progress line and the SOS inside it, professional-specific status lines, professionals see their patient (name, address, Directions) instead of themselves, `#pay` and `#chat` anchors, reference code small.
- **Everywhere:** plain page titles, patient names in professionals' visit lists, messages with unread first, notifications without repeated filler text, readable sizes (16 px body, nothing under 13 px, 44 px targets), light and dark tokens, Urdu right to left with English names isolated.
- **Public site:** hero states what, where, from what price and how professionals are checked; services show "From Rs … a visit"; search shows service, area and gender first, the rest under More filters, with prices on each professional.

Verified locally: typecheck, zero-warning lint, 310 unit and database tests, optimized build, and Playwright suites against the local review database (see TEST_RESULTS.md). Not yet run: Neon, the hosted site, a native Urdu review of the new lines.

## Payments, earnings and payouts — November 23 (branch, not deployed)

Branch `feat/payments` (on top of `feat/urdu`) adds roadmap item 1.5 and the optional SRS v1.0 earnings screen (FR-055). Design: [docs/design/2026-11-22-payments.md](design/2026-11-22-payments.md); plan: [docs/design/2026-11-22-payments-plan.md](design/2026-11-22-payments-plan.md). Owner's decision: **no commission during the launch period** — professionals receive the full price.

- **Paying for a visit:** once a visit is confirmed, its page shows *Pay for this visit* with JazzCash, Easypaisa, Raast and card. Until merchant accounts exist each opens CareAtHome's demo checkout, marked "Demonstration — no money moves", with *Approve* and *Decline*; cards use Safepay when it is switched on. Patients can also pay cash at the visit. One payment per visit; a declined attempt can be retried.
- **Cash:** after a visit starts, its professional presses *Record cash received · Rs X* (always the full price); the patient is notified with the receipt.
- **Receipts:** every paid visit gets a numbered receipt (`CAH-2026-000123`) with date, service, professional, method, amount and "Commission: none" at 0%; the payments list shows receipt numbers and methods for every method.
- **Earnings (professionals, new screen):** this week, this month, all time and waiting to be paid out; each paid visit with commission and share; payouts received; payout account (bank IBAN, or a JazzCash/Easypaisa/Raast mobile number), shown masked.
- **Payouts (administrators, new screen):** what each professional is owed (online payments CareAtHome holds, minus any commission due on cash), their payout account (each view audited), and *Record payout* with a transfer reference. Refunds need a reason; a refund after a payout is carried as money owed back.
- **Commission:** a settings field (0 – 50%, default 0) under the usual password and email-code check; each visit keeps the rate in force when it was booked.
- **Database:** migration 028 (`earnings`, `payouts`, `payout_accounts`, receipt numbers, `private.record_payment` shared with the Safepay callback). The old simulation panel is gone; earlier simulated payments were given receipts and earning entries.
- Everything new is in English and Urdu (`docs/translation/urdu-review.csv`, 1,269 lines).

Verified locally: 9 database checks on PGlite, 8 unit tests, 303 tests in total, typecheck, zero-warning lint and optimized build. Not yet run: migration 028 on Neon, the Playwright suites (`payments.spec.ts`, and `workspace.spec.ts` now covers Earnings and Payouts), and a signed-in browser check. Real money needs JazzCash, Easypaisa, Raast and Safepay merchant accounts.

## Urdu for patients and professionals — November 22 (branch, not deployed)

Branch `feat/urdu` (on top of `feat/official-verification`) adds roadmap item 1.4, beyond SRS v1.0 and supporting NFR-020 usability. Design: [docs/design/2026-11-22-urdu.md](design/2026-11-22-urdu.md); plan: [docs/design/2026-11-22-urdu-plan.md](design/2026-11-22-urdu-plan.md).

- **Language switch:** an اردو / English switch in the header of public pages and the patient and professional workspace, saved in a server-only cookie and on the account (migration 027, `profiles.language`, `set_language`); on a first visit Urdu is used when the browser lists Urdu first. Administrators always see English and have no switch.
- **Right to left:** `<html lang="ur" dir="rtl">`, a self-hosted Noto Nastaliq Urdu font (downloaded only when Urdu text appears) with taller lines, stylesheets mirrored with start/end, arrows flipped, and phone numbers, CNICs, emails, codes and prices kept left to right. Dates use the built-in `ur-PK` format.
- **Translated:** public pages (home, services, find a professional, help, privacy), sign-in, registration, security codes, password and recovery screens, the install banner and display settings, and the whole patient and professional workspace: dashboard, booking form, visits, care courses, chat, SOS, concerns, notifications, profile and verification checklist, schedule, records, reports and sharing, payments, reviews, support and settings. Statuses, notification titles, database error messages and action messages are translated when shown (with names, dates, statuses and document names inside them); unknown text stays English. Security-code emails follow the recipient's account language.
- **Not translated (by design):** administrator screens, what people type, service names entered by administrators, and the generated care-summary report document.
- **Translation quality:** the Urdu is a first draft written for review by a native speaker. `npm.cmd run i18n:export` writes `docs/translation/urdu-review.csv` (1,191 lines with English, Urdu and space for corrections).
- Fixed on the way: `date` columns arrive as `Date` objects, so the saved-reports dates are formatted safely.

Verified locally: 3 new database checks, 9 unit checks (including every Urdu line having the same placeholders as its English line), 286 tests in total, typecheck, zero-warning lint and optimized build. Checked in the real app (production build, public pages without a database): switching to Urdu on the help, privacy, home and registration pages gives a right-to-left Nastaliq layout with translated titles, and the choice is remembered across pages. Not yet run: migration 027 on Neon, `urdu.spec.ts`, and a browser check of the signed-in workspace in Urdu (needs the Neon dev branch).

## Official verification — November 22 (branch, not deployed)

Branch `feat/official-verification` (on top of `feat/visit-safety`) adds roadmap item 1.2, beyond SRS v1.0 and deepening FR-009 – FR-014. Design: [docs/design/2026-11-22-official-verification.md](design/2026-11-22-official-verification.md); plan: [docs/design/2026-11-22-official-verification-plan.md](design/2026-11-22-official-verification-plan.md).

- **Checklist per profession (owner-approved):** nurses — CNIC front and back, a police character certificate issued within the last 12 months, PNMC licence; physiotherapists — CNIC front and back, police certificate, degree, AHPC registration certificate. Each upload asks only for the date it needs (expiry, issue date, lifetime CNIC, or none).
- **Professionals** see each item as Missing, Waiting for review, Accepted, Needs a new copy (with the reason), Expiring soon or Expired, and upload per item; they enter their CNIC (shown masked) and council number.
- **Administrators** review each professional on their own page: registration details (every view audited), a *Check on PNMC* link to the public register, two checks (number on the register, CNIC matches the photos), and accept or ask for a new copy per item. Approval is refused until every item is accepted and current and both checks are done. The list shows checklist progress and a *Needs review* filter, and the dashboard count includes waiting documents. Changing a checked number clears its check and alerts administrators.
- **Expiry:** a daily job (`/api/cron/daily`, 08:00 Karachi time, protected by `CRON_SECRET`) reminds at 30 and 7 days and on expiry, once per document and stage, and tells administrators on expiry. From the expiry date the professional is not offered for new visits; a renewal waiting for review never interrupts a valid copy.
- **Patients** see "ID, police certificate and PNMC licence checked" (or the physiotherapy wording) on search cards.
- **Existing professionals** keep their status but are not offered for new visits until their checklist is complete, and are told what to upload; the demo seed completes the demo nurse's checklist with synthetic documents.
- Migration 026 (`credentials.kind/issued_on/review_status/review_note`, `provider_registration`, `register_document`, `review_document`, `verification_checklist`, `save_registration`, `my_registration`, `registration_for`, `check_registration`, `private.documents_complete`, `private.verification_reminders`; changed `private.eligible`, `verify_provider`, `discover_providers`). CNICs are unique across professionals.
- Fixed on the way: document expiry dates from the database are `Date` objects, which the old profile and administrator screens rendered directly; they are now formatted safely.

Verified locally: 12 new database checks on PGlite, 11 unit tests, 274 tests in total, typecheck, zero-warning lint and optimized build. Not yet run: migrations 019 – 026 on Neon, the daily job on Vercel (needs `CRON_SECRET`), and the Playwright suites (`verification.spec.ts`). Not checked in a browser: the app needs the Neon dev branch to run. The AHPC register link is left out until the owner confirms the official page.

## Visit safety — November 22 (branch, not deployed)

Branch `feat/visit-safety` (on top of `feat/gender-preference`) adds roadmap item 1.3, beyond SRS v1.0 and building on NFR-010. Design: [docs/design/2026-11-22-visit-safety.md](design/2026-11-22-visit-safety.md); plan: [docs/design/2026-11-22-visit-safety-plan.md](design/2026-11-22-visit-safety-plan.md).

- **Check-in and check-out:** Start and Finish read the professional's phone position once (up to 10 seconds) and always go ahead. The database records time, position, accuracy and distance to the visit's pin, and alerts every administrator when a check is more than 500 m away (after allowing for accuracy) or the position was not shared. Administrators and the professional see distances (administrators also get a map link and a "not started" line); patients see times only.
- **Visit pin:** patients save a home location from their profile ("Use my current location", removable; a new usual address clears it), which pins upcoming visits at that address; the booking form can pin the address for one request.
- **SOS:** a button on the visit page for the patient and the accepted professional from 1 hour before to 2 hours after the visit. After one confirmation it raises an urgent SOS report that alerts every administrator (in the app and by email), shows call buttons for Rescue 1122, Police 15 and the patient's emergency contacts, and leads the Concerns queue with the sender's position. Repeated presses within 10 minutes return the same alert; SOS does not use up the daily report limit.
- **Emergency contacts:** up to two per patient in the profile; the professional sees them only after their own SOS on that visit, and every read by someone other than the patient is audited. The booking review reminds patients without contacts.
- **Privacy:** the privacy notice has a Location section; the security header now allows location for CareAtHome's own pages only (`geolocation=(self)`).
- Migration 025 (`visit_checks`, `emergency_contacts`, positions on profiles, bookings and reports; `start_visit`, `complete_visit`, `request_booking`, `request_course` take optional positions; `visit_checks_for`, `save_home_location`, `clear_home_location`, `save_emergency_contact`, `my_emergency_contacts`, `emergency_contacts_for`, `raise_sos`). The demo seed records quiet check-ins and adds a confirmed visit starting 20 minutes after seeding, for showing check-in and SOS live.

Verified locally: 16 new database checks on PGlite, 13 unit tests, 251 tests in total, typecheck, zero-warning lint and optimized build. Not yet run: migrations 019 – 025 on Neon and the Playwright suites (`safety.spec.ts`). Not checked in a browser or on a phone: the app needs the Neon dev branch to run.

## Female or male professional choice — November 22 (branch, not deployed)

Branch `feat/gender-preference` (on top of `feat/concerns`) adds roadmap item 1.1, beyond SRS v1.0. Design: [docs/design/2026-11-22-gender-preference.md](design/2026-11-22-gender-preference.md).

- Professionals record Female or Male on their profile (required in the form; profiles saved before this stay unset and are left out of matches that ask for a gender).
- In the booking form's "Who" step, patients choose No preference, Female professional or Male professional for a single visit or a care course; the list of free professionals follows the choice, and the review step shows it.
- Search has a gender filter and cards read, for example, "Female nurse". "Let the care team choose" keeps the preference: the administrator's offer lists on the visit and course pages only show matching professionals, and the visit and course pages show the preference.
- Migration 024: `provider_profiles.gender`, `bookings.gender_preference`, `care_courses.gender_preference`, and one trigger (`bookings_gender_preference`) that refuses a non-matching professional on every path — request, offer, course hand-over — with "This professional does not match the requested gender". `save_provider`, `request_booking`, `request_course`, `discover_providers` and `course_candidates` take an optional `p_gender`; older calls keep working.

Verified locally: 5 new database checks on PGlite, 5 unit tests, 223 tests in total, typecheck, zero-warning lint and optimized build. Not yet run: migrations 019 – 024 on Neon and the Playwright suites (`gender.spec.ts`). Not checked in a browser: the app needs the Neon dev branch to run.

## Complaints and reports — November 22 (branch, not deployed)

Branch `feat/concerns` (on top of `feat/chat`) adds roadmap item 0.3 and SRS v1.0 FR-041, FR-042, FR-049 and NFR-010. Design: [docs/design/2026-11-22-concerns.md](design/2026-11-22-concerns.md).

- "Report a concern" on visits, care courses and chats for the patient and the accepted professional, with seven categories and a Rescue 1122 reminder. Safety concerns are urgent and notify every active administrator; at most 5 reports per person per day.
- Reports move Open → In review → Resolved or Dismissed; closing needs an outcome note that the reporter sees, and the reporter is notified of each change. The reported person cannot read the report.
- Administrators get a Concerns queue (urgent first, status and category filters) and a detail page with internal notes, links to existing actions, and the reported chat transcript, which is audited every time it is opened. Patients and professionals see "Your reports" in Help & support.
- Migration 023 (`concern_reports`, `concern_notes`, `report_concern`, `update_concern`, `add_concern_note`, `reported_chat`).

Verified locally: 9 new database checks on PGlite, 5 unit tests, 213 tests in total, typecheck, zero-warning lint and optimized build. Not yet run: migrations 019 – 023 on Neon and the Playwright suites (`concerns.spec.ts`). With this, every SRS v1.0 functional requirement except the optional earnings screen (FR-055) is implemented on the branch stack.

## Patient–professional chat — November 22 (branch, not deployed)

Branch `feat/chat` (on top of `feat/care-courses`) adds roadmap item 0.2 and SRS v1.0 FR-034, FR-035 and FR-038. Roadmap: [docs/design/2026-11-22-market-leader-roadmap.md](design/2026-11-22-market-leader-roadmap.md); design: [docs/design/2026-11-22-chat.md](design/2026-11-22-chat.md).

- One chat per single visit and one per care course, opening once the professional accepts; only the patient and the current accepted professional take part. A replaced professional loses access; a new professional sees only their own assignment's messages; the patient keeps everything.
- Read-only 7 days after every visit in the chat is completed or cancelled. Text up to 2,000 characters in Urdu or English. At most one in-app notification per chat per person every 10 minutes.
- Chat panel on the visit page and the course page refreshes every 5 seconds while the page is visible, keeps failed messages with "Try again", and reminds people to keep phone numbers in the app. A Messages section lists chats with unread counts.
- Migration 022 (`chat_messages`, `chat_reads`, `send_message`, `chat_messages_for`, `mark_chat_read`, `chat_threads`); clients have no direct table access.

Verified locally: 13 new database checks on PGlite, 3 unit tests, 199 tests in total, typecheck, zero-warning lint and optimized build. A care-course test that could clash with other tests depending on the clock now uses its own professional. Not yet run: migrations 019 – 022 on Neon and the Playwright suites (`chat.spec.ts`).

## Care courses — November 21 (branch, not deployed)

Branch `feat/care-courses` (on top of `feat/srs-gap-closure`) implements SRS v1.0 FR-029 – FR-033 and BR-006. Design: [docs/design/2026-11-21-care-courses.md](design/2026-11-21-care-courses.md); plan: [docs/design/2026-11-21-care-courses-plan.md](design/2026-11-21-care-courses-plan.md).

- Patients book a care course upfront: one service, 2 – 12 visits on 1 – 3 weekdays at one time, with a chosen professional (free on every date) or the care team. The professional accepts or declines the whole course once; declined or unanswered courses go to the administrator, whose offer also needs acceptance; patients can choose another professional for the whole course.
- Each visit stays an ordinary visit (start, complete with a record, reschedule or cancel after acceptance). Progress (planned, completed, remaining, cancelled) and status (Pending, Not Started, In Progress, Completed, Cancelled) are derived from the visits by `course_overview`, so completed can never exceed planned.
- Migration 021 adds `care_courses`, `bookings.course_id`, `notifications.course_id`, the weekly schedule, candidates and conflicts, course actions and access rules. Single-visit accept/decline/offer/choose refuse course visits (they are now wrappers over the 019 functions). Course-wide changes send one notification per person.
- Screens: Single visit / Care course in the booking form, a Care courses section, a course page with a progress bar, course request cards, "Visit n of N" on visit pages, course links in notifications. The demo data script adds one accepted 4-visit course.
- Two booking-branch defects found while planning were fixed on `feat/booking-decisions` and replayed up the stack: the visit page read `booking_declines` through a table the data client did not allow, and `provider_requests` was read as a single value instead of rows.

Verified locally: 33 new database checks on PGlite (schedule, requests, decisions, guards, notifications, progress, access), unit tests (183 in total), typecheck, zero-warning lint and optimized build. Not yet run: migrations 019 – 021 on Neon, the seed and Neon workflow additions, and the Playwright suites (`care-courses.spec.ts`). The final whole-branch review is still owed.

## SRS v1.0 gap closure — November 21 (branch, not deployed)

Branch `feat/srs-gap-closure` (on top of `feat/booking-decisions`) closes four partial requirements and the safety/privacy notices:

- FR-011 / FR-013: administrators can mark an application **Resubmission Required** with a note; the professional sees what to do next for every status and returns to review by saving the profile or uploading a document (migration 020). Such professionals stay out of search and booking.
- FR-017: professional search gains a minimum-experience filter (any, 2+, 5+, 10+ years).
- FR-053: public help page with common questions and how to reach the care team; linked from the footer and Help & support.
- FR-054: removing availability, removing time off and revoking a shared report now need a second, deliberate click with a warning.
- NFR-006 – NFR-008 and NFR-019: a safety notice (booking platform, not a medical or emergency service; Rescue 1122) on search, booking and help; a privacy notice page; sign-up requires confirming the privacy notice.

Verified locally: 7 new database checks on PGlite, unit tests (132 in total), typecheck, zero-warning lint, optimized build, and a browser look at the help, privacy and sign-up pages on a local production build. Not yet run: migrations 019–020 on Neon and the Playwright suites (sign-up and report-revocation steps were updated). Remaining SRS v1.0 work: care courses (FR-029 – FR-033), patient–professional messaging (FR-034, FR-035, FR-038), complaints and moderation (FR-041, FR-042, FR-049, NFR-010), optional earnings (FR-055), and the NFR measurement, compatibility, retention and requirement-to-test documents.

## Booking decisions: professionals accept or decline — November 20 (branch, not deployed)

Branch `feat/booking-decisions` (on top of the administrator-limit branch) implements SRS v1.0 FR-020 – FR-024, FR-036, FR-037 and BR-003. Design: [docs/design/2026-11-20-booking-decision.md](design/2026-11-20-booking-decision.md); plan: [docs/design/2026-11-20-booking-decision-plan.md](design/2026-11-20-booking-decision-plan.md).

- Patients choose a professional free at their visit time, or let the care team choose. A chosen professional's request is Pending with a respond-by time; the professional accepts (Confirmed) or declines with a reason. Declined, unchosen and unanswered requests go to the administrator, whose "Offer to a professional" still needs acceptance. Patients can choose someone else after a decline or missed deadline.
- Migration 019 adds `respond_by`, `accepted_at`, `booking_declines`, response window and lead-time settings, and a database rule that Confirmed, In Progress and Completed visits must have been accepted. Professionals see a request's address and history only after accepting; before that they read safe fields through `provider_requests`. Existing assigned visits are marked accepted by the migration.
- Every new request needs the owner-confirmed minimum notice (13 hours with defaults: 24-hour window, 12-hour lead). Notifications name what happened ("Your visit is confirmed", "<name> couldn't take this visit").
- Screens use SRS status names (Pending, Finding a professional, Finding a new professional, No reply) over the unchanged stored statuses.

Verified locally: database rules on an in-memory Postgres (PGlite 0.5.15, now part of `npm test`), unit tests, typecheck, zero-warning lint. Not yet run: migration 019 on Neon, the Neon integration and seed scripts, and the Playwright suites (including the new `booking-decisions.spec.ts`). Next: the owner creates a Neon development branch and adds its host to `approvedHosts` in `database/neon-target.json`; then run `db:migrate`, the seed scripts, `test:workflows`, `test:integration` and the browser suites there; merge 018, then 019, and deploy together.

## Administrator limit and separate demo passwords — November 19 (branch, not deployed)

Migration 018 limits CareAtHome to three active administrators. A database trigger refuses any promotion or reactivation beyond the limit, and administrator invitations count pending invitations toward it. The invitation panel states the limit, and the new refusal message is shown to the inviter. The demo-account script now gives the patient, provider and administrator accounts separate generated passwords; `--rotate` replaces an older shared password and signs those accounts out. The admin overview button shows how many professionals are waiting for review and opens the Pending filter.

Verified: all migrations 000–018 apply in a local in-memory Postgres (PGlite 0.5.15), and 17 admin-limit checks pass. Typecheck, zero-warning lint, 64 unit tests (including three new demo-manifest tests) and the optimized build pass. Not yet run: migration 018 against Neon, the demo-account rotation against Neon, and the Playwright suites that read the updated password helper. Next: after the November 20 supervisor session, apply migration 018 with `npm.cmd run db:migrate`, run `npm.cmd run local:seed-accounts -- --rotate`, then the database and browser suites before merging.

## Security patch — November 17

Upgraded Next.js 16.4.0 → 16.4.6 (critical advisories GHSA-2464-fhr4-w9xw, GHSA-673q-mjm6-r5xr and others fixed from 16.4.5) and nodemailer 10.1.2 → 10.1.7 (address-parser advisories fixed from 10.1.4); eslint-config-next follows Next.js. Typecheck, zero-warning lint, 61 unit tests and the optimized build pass. `npm audit --omit=dev` still reports a high-severity picomatch ReDoS inside vitest/vite (pulled in by better-auth); its only offered fix is a breaking vitest downgrade, so it remains open.

## Brand name restored — November 17

The visible app, PWA, email, PDF and Android source name is **CareAtHome** again, matching the SRS v1.0 baseline used for FYP reporting. Package identity, URLs and authenticator issuer are unchanged. The offline cache version is advanced to `careathome-offline-v4` so installed apps receive the renamed offline screen. Earlier entries below that mention Sukoonara Care describe past releases.

## Pakistan launch and payments — released October 22

PR #3 merged as `65d1503a65c10dfb422efaba623a78c10325acb5`; the public version endpoint and visible Sukoonara Care branding match this release. All 12 hosted public/PWA/patient/provider/admin workspace checks passed. Post-merge web and Android runs `39664998712` and `39664998617` passed. The disabled payment webhook returns 503 as intended. Merchant setup remains the next required owner input; production/Play readiness is not claimed.

Owner chose Pakistan, initially 50 daily users and real payments; budget remains undecided. Working brand: **Sukoonara Care**. Web/PWA, email and Android source branding are updated while existing URLs, package identity and authenticator issuer remain compatible. This is not legal-name clearance.

Safepay hosted-checkout preparation and a separate online ledger are implemented. Migration 017 is applied to the approved synthetic Neon database. Default mode remains simulation; no merchant credentials, live activation or real charge occurred. See [merchant setup and acceptance](PAKISTAN_PAYMENTS.md). Migration hashing now tolerates LF/CRLF encoding differences without rewriting historical hashes or accepting substantive changes.

61 unit tests, 22 database checks, typecheck, zero-warning lint, optimized build and 12 local browser checks pass. Cloud application checks and Android packaging passed on `c7c389c`; the renamed APK is documented in the [Android guide](ANDROID_TEST_GUIDE.md). Provider sandbox acceptance, reconciliation, refund operations, production separation and Play signing/device acceptance remain pending. Next owner input: whether an approved merchant account exists (provider name only). No paid hosting selection is required yet.

## Readiness foundation release — October 21

All 34 local browser scenarios and 55 unit tests pass. Typecheck, zero-warning web lint, production dependency audit and cloud web/Android builds pass. PR #2 is merged and release `5a4b1d7` is live at https://careathome-platform.vercel.app. All 12 targeted hosted scenarios pass, and GitHub service-check run `39556419334` confirms liveness and both restricted database connections. The Android debug APK and unsigned bundle are available for synthetic device testing; see [Android test guide](ANDROID_TEST_GUIDE.md). Sixteen non-blocking Android lint warnings remain, and physical-device/Play acceptance is not complete.

The release adds operational health/readiness endpoints, bounded Neon authentication pools, minimal error classifications, opt-in service monitoring, capacity tooling and explicit Android certificate association. The local public-only baseline is 40 requests/two workers with no failures and p95 532 ms; large-scale authenticated capacity is still unmeasured. Scheduled monitoring is off pending usage/alert ownership, with private credentials already configured.

Next required owner inputs: operating organization, launch country, expected daily/concurrent users, hosting budget and real-payment scope. Then complete the [production roadmap](PRODUCTION_ROADMAP.md), including production separation, backups/restores, privacy/deletion/retention, email delivery, security/device acceptance and permanent Play identity/signing. The app remains a synthetic demonstration. Automatic approval review blocked removal of the temporary local Android generator directory; it remains ignored and excluded from application/build tooling, and no further deletion was attempted.


## Production readiness and Android — October 20 (in validation)

Added uptime/protected database-readiness endpoints, privacy-conscious error classifications, bounded pooled authentication connections, an opt-in monitoring workflow and a production-safe public-load harness. Added the Android TWA source project and GitHub cloud build, plus a certificate-controlled asset-links endpoint. The provisional Android identity is explicitly a demo; the release bundle is unsigned. No local Android SDK or Docker was installed, and no paid plan was selected.

Updated older patient/provider/admin/browser acceptance tests to complete real email OTP. Added a [production roadmap](PRODUCTION_ROADMAP.md), [privacy data inventory](PRIVACY_DATA_INVENTORY.md) and machine-readable release prerequisites. The release preflight currently fails as intended because production business, operational and Play evidence is not supplied. `OPS_HEALTH_TOKEN` was configured privately for Vercel Production/GitHub; the scheduled monitoring switch remains off pending usage/alert-owner review.

55 unit tests, corrected typecheck and clean optimized build pass; expanded browser and Android build acceptance are in progress. Android's first build found a minimum-SDK mismatch; the source now requires API 24 as its browser library does. See [TEST_RESULTS.md](TEST_RESULTS.md) for subsequent results. Next: complete browser/capacity/cloud-build validation, publish the tested web improvements, then obtain the organization/country/capacity/budget/feature decisions required for production.

## Automatic OTP and security hardening — October 19 (released)

Sign-in OTP now sends automatically, survives refresh without sending another email, shows the actual expiry countdown and enables manual resend after expiry. Successful verification opens a fresh dashboard document; notification delivery no longer delays navigation. Added byte-counted public request limits, session-bound password-check throttling, a shared hosted source-IP authentication budget and browser restrictions. No database migration or new dependency is required. See [SECURITY_REVIEW.md](SECURITY_REVIEW.md).

Typecheck, zero-warning lint, 48 unit tests, optimized build, 17 account-security database checks, 11 OTP database checks and five HTTP authentication checks passed. All six targeted security/browser scenarios passed in 3.0 minutes, including automatic delivery, refresh reuse, expiry/resend and dashboard navigation. All five PWA scenarios passed separately. Release fe08464 passed GitHub checks and is deployed to the public link; all eleven hosted scenarios have passing evidence across the main run and one corrected-fixture rerun. See [TEST_RESULTS.md](TEST_RESULTS.md). Next: scheduled backup/reminder configuration, monitoring and physical-device acceptance, as detailed in the security review. Gmail inbox placement remains recipient-dependent.

## Email OTP implementation — October 19 (released)

Implemented email verification for new/untrusted sign-ins, password recovery, sensitive account/admin settings, invitations, session revocation and authenticator maintenance. Added a Gmail SMTP adapter, encrypted synthetic inbox, bounded attempts, expiry, single-use/context-bound codes and remembered-device retirement. See [EMAIL_OTP.md](EMAIL_OTP.md). Migrations 011–016 are applied; 013 preserves compatibility with the older public server until the OTP release. New sessions from the OTP server explicitly require verification.

The owner configured all three Gmail variables privately in Vercel Production. A staged deployment sent a real verification email, and the owner confirmed successful OTP sign-in on October 19. Credentials and codes were not shared in chat. Release 7dff75f is live at the public application. GitHub checks passed and all four hosted security workflows passed in 2.4 minutes. The temporary review alias was removed and both disposable delivery accounts were retired. Next: monitor delivery and expand real-recipient, device and operational acceptance. Current verification evidence is in [TEST_RESULTS.md](TEST_RESULTS.md).

Public demonstration: https://careathome-platform.vercel.app. Private source: haseeb9876/careathome-platform. Vercel automatically deploys master. No Docker.

## Account administration and session security — October 18

Implemented current-password-protected password changes, verified email changes, MFA-protected administrator invitations and session listing/revocation. Migration 010 is applied. Invitations are single-use, expiring and revocable; public signup cannot choose admin. Email changes preserve the original login until verification. Password and email changes retire all sessions and create audit evidence. Added an encrypted synthetic inbox/shared Resend transport adapter with explicit delivery status; real email delivery remains unconfigured. See [ACCOUNT_SECURITY.md](ACCOUNT_SECURITY.md).

Typecheck, zero-warning lint, 39 unit tests, production build, 17 database security checks, eight HTTP authentication checks and three recovery checks passed. Both new production-browser workflows passed, including mobile settings accessibility. Initial browser selector failures were corrected; rapid authentication checks encountered the existing rate limit, which is preserved and respected by the new test. All three role workspace regressions passed in 57.1 seconds; the mobile settings screenshot was reviewed. Release 5a02333 passed GitHub checks and deployed to the public Vercel alias. All five hosted account-security and role-workspace scenarios passed in 1.4 minutes; the public version endpoint matched the release. Afterwards: configure a verified outbound sender and perform real delivery acceptance, then the remaining operations/device acceptance listed in the security guide.

## Dark by default — October 17

Dark is now the first-visit and invalid/missing-storage fallback, including server-rendered HTML and the offline screen. Explicit saved Light/Dark/System choices are preserved. Typecheck, zero-warning lint, 36 unit tests, the optimized build and three targeted browser scenarios passed: default dark on a light-mode device, saved choices/cross-tab/system changes, blocked storage and offline fallback. The offline cache version is advanced so installed apps receive the new fallback. Next acceptance remains physical-phone appearance/installation review and the service work below.

## Appearance release — October 17

Added Light, Dark and System appearance across public pages and all role workspaces, with pre-paint preference restoration, live device-theme changes, cross-tab synchronization and a blocked-storage fallback. Added larger-text reading comfort, accessible modal controls and the same controls in account settings. Dark surfaces include forms, status badges, installation/update notices and the public offline fallback; print remains light. No new dependencies or database changes. See [APPEARANCE.md](APPEARANCE.md).

Typecheck, zero-warning lint, 36 unit tests and the optimized build passed. All six new appearance browser scenarios passed, including mobile/desktop contrast scans and all three role settings. The existing suite passed 18 of 19 scenarios: the 5 MiB credential test timed out at document validation after transferring the file. The targeted retry completed upload/validation but hit the four-minute test deadline during download. Release 46f241b passed GitHub checks and deployed Ready to the public Vercel alias. All twelve targeted hosted scenarios passed, including all six appearance cases, all five PWA cases and the full credential transfer/content check (25.4 seconds). Visual screenshots were reviewed. The appearance release is complete; the earlier local transfer timeouts remain documented, not erased by the hosted pass. Next: physical iPhone/Android appearance and installation acceptance, then the existing email/backup service work below.

## PWA release — October 17

Added installable CareAtHome manifest, home/care-pulse icons (Android and Apple), an inline first-visit invitation, iOS installation instructions, a dismiss/reopen preference, and installed-mode suppression. Public-only offline fallback caches two resources; care data and submitted forms are not cached. New launches request current HTML, and open apps check for a release and offer refresh without clearing unfinished work automatically. See [PWA.md](PWA.md).

Typecheck, zero-warning lint, 36 unit tests, production build and all 19 Chrome scenarios passed. A normal Chrome profile reported no installability errors and exposed the real install button. Release `7688592` passed GitHub checks and deployed Ready; all six targeted public PWA/accessibility scenarios passed in 30.6 seconds. The public version endpoint matches the release Git SHA. Physical Android/iPhone OS installation and home-screen appearance are the next device acceptance step, distinct from browser simulation. Existing email/backup/nonfunctional acceptance dependencies below remain unchanged.

## SRS usability release

Re-read the supplied 40-page SRS and documented all fourteen acceptance criteria in [SRS_REVIEW.md](SRS_REVIEW.md), with primary W3C/NHS design references and explicit operational dependencies. Improved booking validation/error recovery, review details and state explanations; mobile focus/keyboard/skip navigation; form readability; provider filter validation, results and failure feedback. Retired identified old test providers/services from public discovery through audited procedures while preserving history.

36 unit tests and 59 live Neon workflows passed. Fourteen Chrome scenarios have passing evidence across the optimized suite and the corrected patient-journey rerun. Initial failures and exact limitations are in [TEST_RESULTS.md](TEST_RESULTS.md). Release `15e79b4` passed GitHub checks and deployed to the public Vercel alias; all seven targeted hosted Chrome scenarios passed in 1.3 minutes. The next operational step is a verified outbound email provider/domain, followed by scheduled backup/retention configuration and broader nonfunctional acceptance. Conditional scope remains open; this does not declare complete clinical or stakeholder acceptance.

## Cleanup release

Removed retired Supabase configuration, migrations, scripts and integration suites from the active tree; their history remains in Git. Applied Neon migrations 000-009 are unchanged. Removed the unused application pool, superseded upload action, duplicate visual capture tool, obsolete matrix generator and unused Nodemailer packages.

Split dashboard rendering into fourteen named screen modules with an explicit role registry. Extracted action validation/procedure definitions from server action execution. Split the global stylesheet into six ordered stylesheets; parsed CSS rules and declaration order were checked to be identical. Private local environment, backup and SRS files are preserved.

The maintenance guide describes ownership, setup, migrations, verification and deployment. Static checks, zero-warning lint, 33 unit tests, optimized build and 59 Neon workflows pass. Twelve of thirteen Chrome scenarios passed across local runs; administrator access passed on retry. Cleanup commit 0ffc743 is deployed and GitHub CI passed. On resume, all six private-storage scenarios passed, including the 5 MiB signed transfer, overwrite protection and unauthorized access checks. The targeted public Chrome credential journey also passed in 40.4 seconds, including byte-exact download and disguised-content rejection. The earlier failure was intermittent; its root cause is not established, and the 90-second timeout/retry guidance remains. All five hosted role/report/accessibility scenarios passed. See TEST_RESULTS.md for detailed evidence. The requested cleanup is complete and its previously blocked upload scenario now has a successful hosted rerun. Continue monitoring storage reliability; the next product steps are the service/acceptance items below.

## Existing verified functionality

The previous release passed 13 hosted Chrome scenarios plus receipt PDF export, 59 Neon care-workflow checks, 18 foundation checks, 8 HTTP auth scenarios, 3 recovery checks, 6 private storage scenarios and 33 unit tests. Those results predate the current refactor and are regression baselines.

## Light theme default — December 16

Light is now the first-visit theme and the fallback when nothing is saved or storage is blocked (server HTML, pre-paint script and offline screen). A user's saved Light, Dark or System choice still applies on every later visit. Offline cache advanced to v6 so installed apps get the new fallback. The accessibility suite now saves the theme explicitly, because the old "light" runs were actually rendered dark; this exposed one light-mode contrast failure (summary text on Help), now fixed. Typecheck, lint, 468 unit tests and the appearance, workspace, PWA and light/dark WCAG browser tests pass locally.

## Remaining product/service work

External email transport, scheduled backups, broader performance/browser/accessibility acceptance and the conditional/deferred SRS features remain open. Payments are simulated and summaries deterministic. The phrase "other app" still needs a project name/path before work can begin in another repository.



## Brand and features — December 18

New Home cross logo (chosen by the client) across the site, workspace, app icons and loading screen.
Administrators can now rename the service, change its tagline, colour, logo, contact details and a
site notice, switch eight optional features off and pause sign-ups, from Brand and features
(migration 058, docs/BRAND_SETTINGS.md). Changes show on every page at once, and switched-off
features are refused in the database as well as hidden. Tests: tests/db/brand-settings.test.ts,
tests/unit/brand.test.ts, tests/e2e/brand-settings.spec.ts.
