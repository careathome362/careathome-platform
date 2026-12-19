# Test evidence

## Pre-launch phone round, alerts and backups — December 19 (branch `feat/prelaunch`)

- Target: a local PostgreSQL copy with migrations 001–058 and the demo seed (local review mode). Live database untouched.
- Phone round: every screen for every role (61 screens) at 360 × 740 px, touch emulation. No sideways scrolling or
  content off screen anywhere; cramped spots fixed (see PROGRESS). `layout.spec.ts` now checks 360 px instead of 375.
- Slow network (production build, 4× slower CPU): first content on screen in about 1.7 s on slow 3G (400 kbps,
  400 ms) and 0.6 s on fast 3G; pages fully loaded in about 9 s and 2.6 s; about 350 KB transferred on a first
  visit (later visits use the app's cache).
- Checks: typecheck, zero-warning lint, Prettier, 660 unit and database tests, production build. Playwright (Chrome)
  28 passed: accessibility (WCAG 2 AA, light and dark, all roles), layout, workspace, public, admin console, CSP.
- Error alerts: unit tests for throttling (one per 15 minutes, 12 a day) and alert text; `/api/client-error` accepts
  only a known area (204), refuses anything else (400) and cross-site posts (403).
- Backups: dump → restore into a fresh PostgreSQL with only the app's roles created → all 75 tables back with matching
  row counts; gpg encrypt/decrypt round trip identical; the drill's restore and count steps run as written.
  Not run here: the workflows on GitHub's machines (first run happens when the owner switches them on).

## Open requests with price offers — November 28 (branch, not deployed)

- Target: the Neon `release-test` copy with migrations 031–035 applied. The live database is untouched (still at 029).
- Full run 397 passed (57 files): PGlite database tests for open requests (16), cancellations (17, including paying again after a re-opened visit and a checkout started before a cancellation) and notification delivery, plus unit tests for price bands, request status, the wizard's professional choice and a visit's current payment. Typecheck, zero-warning lint and the optimized build passed.
- Neon integration suites on `release-test`: after 031–034, `test:integration` 18, `test:workflows` 67, `test:otp` 11, `test:gateway` 22 and `test:account-security` 17 checks passed; after 035, `test:gateway` 22, `test:integration` 18 and `test:workflows` 67 passed again.
- Playwright (Chrome) against the copy: `open-requests.spec.ts` 2 passed — an open request posted at Rs 3,700, seen by the nurse without the address, offered at Rs 4,000 with a note, chosen and confirmed, then cancelled by the nurse and open for offers again, then cancelled free by the patient; and a private request where the nurse offers Rs 3,800 and the patient accepts. Also passed: `booking-decisions.spec.ts` 1, `accounts.spec.ts` 2, `payments.spec.ts` 3, `layout.spec.ts` 4 (every page at 375, 768 and 1280 px in English and Urdu, including the new Live requests board) and `workspace.spec.ts` 5.
- Found by these tests and fixed: in the booking wizard, choosing "Let the care team choose" before the list of free professionals loaded was switched back to "Get offers" when the list arrived. Older browser tests were updated for "Get offers" being the default and for the cancellation reason list; tests that need the demo nurse at a random time now try another time when earlier runs left her busy.
- Final self-review (by the author, no independent reviewer) found two gaps, both fixed with tests that failed first: a visit re-opened after a professional's cancellation could never be paid again (the refund counted as "already paid"), and a checkout started before the cancellation could still complete; a professional's counter-offer on a private request never reached the patient's screen.
- Observed, not caused by this branch: during the 20-minute layout run one Neon connection dropped ("Connection terminated unexpectedly") and a few page loads could not read the session until the pool reconnected; the test still passed.
- Not run: the live site (nothing released), Safepay card checkout after a re-opened visit (not live), `test:storage`.

## Pre-handover fixes — November 28 (branch, not deployed)

- Chat refresh (`chat-poll.test.ts`, 5 tests): checks slow from 5 to 10, 20 and 30 seconds while a chat is quiet; messages already shown are ignored. In Chrome against the `release-test` copy, an idle open chat made 42 server calls in 125 seconds before the change (each check returned the newest message again and also called "mark as read") and 14 after, slowing from about every 6 to about every 12 seconds. `chat.spec.ts` passed (a reply still appears without reloading).
- Security: the old `simulate_payment` call returned an already-paid visit's payment id before checking the caller. Migration 030 refuses everyone but the visit's patient. PGlite `payments.test.ts` 10 passed, including the new check (it failed before the fix). Applied to `release-test` only.
- Neon integration suites updated to the 018–029 rules and run against `release-test`: `test:gateway` 22, `test:account-security` 17, `test:integration` 18 and `test:workflows` 67 checks passed. Without storage keys the fixtures keep document metadata only (`test:storage` covers files).
- Full run 327 passed (327); typecheck and zero-warning lint passed.
- Not run: the live site (nothing released), `test:storage` (needs the Vercel storage keys).

## Live release check — November 27 (b25b0bc)

- `/api/app-version` reported `b25b0bc` about 60 seconds after the merge. `/`, `/services`, `/providers`, `/help`, `/privacy`, `/auth`, `/auth?mode=register`, `/api/health` and the web manifest returned 200; `/api/cron/daily` without the secret returned 401.
- In a browser (not signed in): the redesigned home page loads; `/providers` lists the demo nurse with "ID, police certificate and PNMC licence checked" and "Female nurse"; no console errors.
- Live database: 30 migrations recorded, last `029_sign_in_methods.sql`; one active administrator.
- Not run on live: anything signed in, document upload.

## Release rehearsal on a Neon copy of the live database — November 25–27

- Target: Neon branch `release-test`, a copy of `development` (the live database) made on November 24, host `ep-little-dust-b3g91ehs` (added to `approvedHosts`). Migrations 018–029 applied in one transaction in about 10 seconds; the hashes of 000–017 were verified first.
- Copy-only data steps (a rehearsal for live): the copy's runtime role passwords were replaced; 23 of 24 active administrators (all synthetic `.test` leftovers from October test runs) were switched off, keeping `admin@careathome.test`, because migration 018 allows 3; the demo account passwords were set to the ones in `.env.demo`; the demo nurse got a synthetic document checklist (records only, no file bytes), gender Female and a longer availability window (hers ended on 13 January 2027); `local:seed-care` added the demo course and a visit starting soon.
- Neon integration suites: `test:otp` passed. `test:integration`, `test:workflows`, `test:account-security` and `test:gateway` do not pass: they were written before 019–026 and stop where a new rule applies (verification needs documents, a confirmed booking needs acceptance, the administrator limit, document upload needs the storage keys). Their fixtures now use the approved-host list and switch off the synthetic administrators they create; updating the suites to the new rules is still open.
- Playwright (Chrome) against the copy: the first full run had 35 passed, 19 failed and 3 skipped (55.9 min). The failures were out-of-date tests (sign-up role cards, the administrator home, the document forms, text that now appears twice), leftover test administrators at the limit, missing demo data, the email-code limits (30 per address per hour from one computer) and fingerprint sign-in on `127.0.0.1`. After the fixes, 18 of the 19 passed in reruns at `http://localhost:3000`. `credentials.spec.ts` reaches the upload and stops at "Unable to start the upload" because the storage keys exist only in Vercel; it was not run to completion.
- One app bug found and fixed: on phones the account menu's Display row had no button, because `premium.css` hid every appearance button inside the top bar. Now only the top bar's own button is hidden. Checked at 390 px with screenshots; `appearance.spec.ts` and `account-menu.spec.ts` 8 passed.
- Typecheck, zero-warning lint, 321 passed (321) and the optimized build passed.
- Load (`scripts/load-public.mjs`, the built app on this laptop reaching Neon in Singapore, public pages only): 10 at once, 200 requests, 0 failures, p95 859 ms; 20 at once, 400 requests, 0 failures, p95 2,622 ms (`/providers` slowest at 3,093 ms). This is not signed-in or clinical capacity.
- Not run: document upload end to end (needs the Vercel storage keys), anything on the live site.

## Security review and alignment check — November 24 (local review mode)

- Unit `sign-in-rules.test.ts` now 8 tests: fingerprint setup only from a fully verified, fresh, non-administrator session; Google never skips an administrator's checks or an authenticator app (passkeys may); accounts only from Google-verified emails. `payments-ledger.test.ts`: live payments offer no demonstration checkout. Full run 321 passed (321); typecheck, zero-warning lint and optimized build passed.
- Playwright against the local review database: `passkeys.spec.ts` 2 passed (a password-only session gets 403 when adding a passkey; add, sign in with it, remove). `layout.spec.ts` 4 passed — every public, patient, professional and administrator page at 375, 768 and 1280 px in English and Urdu with no sideways scrolling and nothing off the screen (sideways-scrolling filter chips and tables excluded by design), screenshots reviewed; `payments.spec.ts` 3 and `account-menu.spec.ts` 2 passed in the same run.
- `npm audit --omit=dev`: 0 vulnerabilities. No secrets in tracked files.
- Not run: Neon, the hosted site, a real Google sign-in.

## Easy, secure sign-in — November 24 (local review mode)

- Unit `sign-in-rules.test.ts` (5): role cookie round-trip; tampered, expired (11 min), missing, wrong-key and invalid roles refused; only Google and passkey sign-ins skip the email code; Google links only to confirmed patient/professional accounts and never administrators; disconnecting Google refused when it is the only way in. PGlite `sign-in-methods.test.ts` (3): passkeys readable and writable only by the sign-in service (not `authenticated`, `careathome_app`, `anon`, `service_role`); credentials unique; photo preference defaults off.
- Playwright against the local review database: `passkeys.spec.ts` 1 passed (virtual authenticator: add a fingerprint sign-in in Settings, sign out, sign in with it without an email code, remove it); `account-menu.spec.ts` 2 passed (keyboard open, Manage your account → Settings, Escape returns focus; Urdu at 375 px fits); `google-start.spec.ts` 2 passed with a temporary test-only Google key (only openid, email and profile requested, return address `/api/auth/callback/google`, account chooser shown; create-account needs the privacy agreement and sets the signed http-only role cookie). The test caught and fixed duplicated Google scopes.
- Full run 318 passed (318); typecheck, zero-warning lint and optimized build passed.
- After the top-bar change: `workspace.spec.ts`, `pwa.spec.ts` and `payments.spec.ts` 13 passed against the local review database.
- Not run: a real Google sign-in (needs the owner's Google key), administrator passkey refusal in a browser (covered by the server rule), anything on Neon or the hosted site.

## Premium redesign — November 23 (local review mode)

- Unit `home-when.test.ts` (6): "now", "in N min", today, tomorrow and dated labels in the service's time zone; maps search link for an address; initials skip separators. `booking-actions.test.ts` unchanged scope. Full run 310 passed (310); typecheck, zero-warning lint and optimized build passed on the final code.
- Playwright against the local review database (`PLAYWRIGHT_BASE_URL=http://localhost:3000`, Chrome): `payments.spec.ts` 3 passed (pay a visit through the demo checkout and get a numbered receipt; earnings and payout account; payouts screen and commission setting); `pwa.spec.ts` 5 passed (install sheet not on the first screen, offered from the second page view, dismissal remembered); `workspace.spec.ts`, `urdu.spec.ts`, `public.spec.ts` and `gender.spec.ts` 13 passed — 9 on the first run and the 4 that failed then (the More button's name included its badge; the tablet header overflowed at 768 px) after the fixes.
- Browser review of every role's main screens at 375 – 411, 768 and 1280 px, English and Urdu, light and dark.
- Not run: `safety.spec.ts` (needs a visit seeded about 20 minutes ahead), the document-upload and Neon-only suites (no local bucket), anything on Neon or the hosted site.

## Payments — November 23 (local only)

- PGlite `payments.test.ts` (9): commission starts at 0%, is copied at booking and changes only new bookings; demo online payment gives one receipt and one earning; retry after decline and no second payment; a demo checkout cannot confirm a sandbox or live payment; cash only by the visit's professional after it starts; payouts settle open entries and refunds after payout become money owed back; professionals see only their own earnings and payouts, patients none, payout accounts private and audited; the old simulation call goes through the ledger; a Safepay confirmation writes the earning.
- Unit `payments-ledger.test.ts` (8): amount owed for online and cash entries; week, month, all-time and waiting totals; refunds after payout; methods offered with and without Safepay; every method named in both languages; receipt lines (number, method, no commission at 0%, commission, cash, refund); payment notifications and messages translated to Urdu. `booking-actions.test.ts` now checks the commission field (0 – 50).
- Full run 303 passed (303); typecheck, zero-warning lint and optimized build passed.
- Not run: Neon migration 028, Playwright `payments.spec.ts` and the updated `workspace.spec.ts`, and a signed-in browser check (needs the Neon development branch).

## Urdu — November 22 (local only)

- PGlite `language.test.ts`: English by default, only the signed-in person's language changes, only English or Urdu accepted, only signed-in people, and the sign-in service can read a person's language and role for security-code emails.
- Unit `i18n.test.ts`: administrators always English; device choice first, then a browser that lists Urdu first; right-to-left and `ur-PK`; placeholder filling; every English line has a non-empty Urdu line with the same placeholders and no extra lines; notification titles with names, statuses, document names and dates translated; every patient/professional notification translated; unknown text and English pages unchanged; status, date and day words in Urdu. Full run 286 passed; typecheck, zero-warning lint, optimized build passed.
- Real app (production build, no database): `/help`, `/privacy`, `/` and `/auth?mode=register` switched to Urdu — `lang=ur`, `dir=rtl`, Nastaliq font, translated text and tab titles, email field left to right, choice kept across pages, switching back works.
- Not run: Neon migration 027, Playwright `urdu.spec.ts`, the signed-in workspace in Urdu in a browser.

## Official verification — November 22 (local only)

- PGlite `official-verification.test.ts`: checklist per profession, all missing at first, readable only by the professional and administrators; date rules (PNMC expiry required, lifetime CNIC, police issued within 12 months and expiring 12 months after issue, wrong item types and expired dates refused, unregistered files refused); per-item review with a required reason, professional notified, audited, re-upload and acceptance, expiring soon, withdrawal of an accepted copy; registration stored formatted, masked for the professional, full and audited for administrators, refused to patients and other professionals, table not readable, CNIC unique; approval refused until all items are accepted and both checks done; eligibility drops on expiry, a waiting renewal does not interrupt, the expiry setting switches the check off; changing a checked number clears the check, alerts administrators and keeps confirmed visits; reminders at 30 / 7 days and on expiry once each, administrators told on expiry, a missed day sends only the most urgent stage, only verified professionals, not callable by users; the search flag; professionals verified before the migration keep their status, old documents become accepted "other" documents, and they are notified.
- Unit `verification-checklist.test.ts`: items and date rules per profession, CNIC formatting, register links and badge wording, database date reading, the administrators' card summary, the daily job's secret handling (not configured, wrong, right, failing), action schemas, allowed messages, row reads. Full run 274 passed; typecheck, zero-warning lint, optimized build passed.
- Not run: Neon migration 026, the Vercel daily job, Playwright `verification.spec.ts`, a browser check of the upload, review and checklist screens.

## Visit safety — November 22 (local only)

- PGlite `safety.test.ts`: distance in metres; the home spot is copied to requests at the profile address and not to others; a sent position is used and invalid ones refused; saving a home spot pins upcoming visits at that address and a new address clears it; checks record accuracy-allowed distances, flag a far finish and alert administrators with the agreed wording; a start without location still starts and is flagged; an unpinned visit records the position without a flag or alert; the patient sees times only and outsiders are refused; SOS creates an urgent report, alerts administrators, notifies and audits; a second press within 10 minutes returns the same alert; the professional can send one even after 5 reports, others cannot, and a bad position is dropped rather than refused; SOS is outside the daily limit; the 1-hour-before / 2-hours-after window; at most two valid contacts; the professional reads contacts only after their own SOS on that visit; outside reads audited; the tables are not readable directly.
- Unit `safety.test.ts`: reading the position (success, refusal, unsupported, timeout); distance wording matches the database; flag labels, map link, emergency numbers; SOS window and late starts; start/finish schemas never fail over a bad position; emergency contact action; optional request positions; allowed messages; row reads. Full run 251 passed; typecheck, zero-warning lint, optimized build passed.
- Not run: Neon migration 025, Playwright `safety.spec.ts`, a phone or browser check of location prompts, Start/Finish and SOS.

## Female or male professional choice — November 22 (local only)

- PGlite `gender.test.ts`: professionals save Female or Male and other values are refused; a request to a matching professional succeeds, a non-matching or unset one is refused, and an invalid preference is refused; the care team's offer must match; a care course carries the preference to every visit and refuses a non-matching hand-over; search and course candidates filter by gender.
- Unit `gender.test.ts`: options, labels, booking and course form values, the required profile field, allowed messages. Full run 223 passed; typecheck, zero-warning lint, optimized build passed.
- Not run: Neon migration 024, Playwright `gender.spec.ts`, a browser check of the booking form.

## Complaints and reports — November 22 (local only)

- PGlite `concerns.test.ts`: patient and accepted professional report a visit; visits, courses and chats the reporter is not part of are refused; the reported professional and other users cannot read reports; safety concerns are urgent and notify every administrator; receipt notification; category and length rules; 5 per day limit; status flow with required outcome and reporter notifications; notes administrator-only; reported chat readable by administrators only through its report, with an audit row.
- Unit `concerns.test.ts`: categories, action schemas, allowed messages, data access. Full run 213 passed; typecheck, zero-warning lint, optimized build passed.
- Not run: Neon migration 023, Playwright `concerns.spec.ts`.

## Chat — November 22 (local only)

- PGlite `chat.test.ts`: chat opens only after acceptance; strangers, other professionals and administrators cannot read or send, and clients cannot read the table directly; one chat per course (a course visit's id is refused); message order; a replaced professional loses earlier messages while the patient keeps them; closing 7 days after the last visit; length limits; one notification per chat every 10 minutes; Urdu text round-trips. `chat-threads.test.ts`: unread counts, marking read, counterpart names, strangers see nothing.
- Unit `chat.test.ts`: phone-number reminder and data-client access. Full run 199 passed; typecheck, zero-warning lint, optimized build passed.
- Not run: Neon migration 022, Playwright `chat.spec.ts`.

## Care courses — November 21 (local only)

- PGlite suites `course-schedule`, `course-requests`, `course-decisions`, `course-notifications`, `course-progress`: weekly dates in Asia/Karachi time including weeks that wrap; weekday, visit-count and 180-day refusals; every date checked before a course is created, with clashing dates listed; idempotent requests; minimum notice; whole-course accept and decline; overlapping courses (the second accept confirms nothing); cancelling one pending visit then accepting the rest; offers needing acceptance and skipping decliners; patient re-choice; whole-course cancellation skipping visits inside the cutoff; single-visit actions refusing course visits; rescheduling only after acceptance; one notification per person for request, accept, decline, offer, cancel, expiry and release; status Pending → Not Started → In Progress → Completed; cancelled visits leaving the plan; completed never above planned; visits needing a new professional; who can see a course.
- Unit tests: course display helpers, request grouping, course actions, form rules, data-client rows for set-returning functions and the decline table. Full run: 183 tests passed. Typecheck, zero-warning lint and optimized build passed.
- Not run: Neon migration 021, seed and workflow additions, Playwright `care-courses.spec.ts`.

## SRS gap closure — November 21 (local only)

- `tests/db/verification.test.ts` (PGlite): resubmission decision with a required note and notification; return to Pending by saving the profile or uploading a document; no search or booking while resubmission is required; reject allowed and direct verify refused afterwards; minimum-experience search filter.
- Unit tests: verification next-step messages and the verification action schema. Full run: 132 tests passed. Typecheck, zero-warning lint and optimized build passed.
- Browser look (local production build, no database): help page, privacy page, footer links and the sign-up privacy checkbox render as intended.
- Not run: Neon migration 020 and Playwright suites (`accounts.spec.ts` now ticks the privacy checkbox; `workspace.spec.ts` confirms report revocation).

## Booking decisions — November 20 (local only)

- New database suite on PGlite 0.5.15 (`tests/db`, run by `npm test`) applies migrations 000–019 and checks: requests with a chosen professional and respond-by deadline; care-team requests going straight to the queue; eligibility and minimum-notice refusals; idempotent retries; the older five-argument call; the "Confirmed needs acceptance" rule; backfill and access for existing visits; accept, decline and their refusals; overlapping accepts (only one wins); professionals seeing open requests only through the safe function; cancelled requests disappearing; offers needing acceptance; no re-offer to a decliner; re-offering unanswered requests; late offers refused; patient re-choice; reschedule keeping or releasing the professional; expiry; suspension releasing open requests; settings compatibility; all notification titles.
- Unit tests for status labels, overdue detection, decline reasons, action schemas, allowed messages and the approved database target list. Typecheck and zero-warning lint pass.
- Not run: Neon migration 019, `test:workflows`, `test:integration`, the seed scripts and Playwright suites (`booking-decisions.spec.ts`, updated `admin.spec.ts` and `accounts.spec.ts`). PGlite is not the production engine build, so Neon checks remain required before merge.

## Administrator limit and demo passwords — November 19 (local only)

- Migrations 000–018 applied in order to an in-memory PostgreSQL (PGlite 0.5.15 with pgcrypto and btree_gist). 17 checks passed: three promotions allowed, a fourth refused and rolled back, edits to existing administrators unaffected, deactivation frees a place, reactivation over the limit refused, invitations refused at the limit, pending invitations counted, re-sending to the same address replaces the pending invitation, email-change links unaffected, acceptance refused when the limit filled after invitation and allowed once a place is free.
- Typecheck, zero-warning lint, 64 unit tests (three new demo-manifest tests) and the optimized build passed.
- Not run: Neon migration, `--rotate` against Neon, Playwright suites. PGlite is not the production database engine build, so Neon checks remain required before merge.

## Hosted Pakistan-brand release — October 22

PR #3 merged as `65d1503a65c10dfb422efaba623a78c10325acb5`. Public `/api/app-version` returned this SHA, and browser inspection confirmed Sukoonara Care branding. All 12 hosted public/PWA/role-workspace scenarios passed in 2.8 minutes. The unconfigured payment webhook returned 503. Master application run `39664998712` and Android run `39664998617` passed. Initial command-line verification encountered transient connection/TLS timeouts; subsequent browser and hosted test verification succeeded. No provider checkout or real-money acceptance was performed.

## Pakistan payment foundation — October 21 (validation)

- 61 unit tests pass, including six Safepay tests for live gates, server checkout requests, redirect origins, malformed responses, HMAC tampering/merchant mismatch and capture/refund validation.
- Migration 017 passed 22 draft checks with fixtures/schema rolled back, then was applied; the same 22 checks passed against the applied schema with fixtures rolled back. Coverage: OTP/ownership/payable status, server amount, initialization lease/nonce, environment isolation, duplicate capture, incorrect amount, failure after success, refund ordering, independent visit status, simulation exclusion and effective grants. Grant assertions are not a full concurrent RLS penetration test.
- Initial draft tests failed because the migration owner cannot assume runtime roles. Effective grants are now checked without escalating that owner. Migration initially stopped on Windows newline conversions in older scripts; LF/CRLF equivalence was verified against ledger hashes before adding portable checks.
- A test environment typing error and JSX lint error were corrected. Final build/browser/cloud evidence is pending. External Safepay checkout, bank settlement and live refunds remain untested without merchant credentials.
- Subsequent checks: typecheck, zero-warning lint and optimized build pass; all 12 local public/PWA/patient/provider/admin workspace browser scenarios pass using installed Chrome. The first browser attempt could not find Playwright's bundled browser (one HTTP test passed, eleven browser launches failed); no browser download was needed. Disabled webhook returns 503 to unauthenticated POST. Cloud web runs `39609039567`/`39609091437` and Android runs `39609039339`/`39609091936` passed. The renamed Android artifact was downloaded and hashed; physical-device acceptance remains pending.
- The ledger now pins an additional canonical LF content hash only after matching verified historical bytes. Original hashes remain intact, including older mixed-newline files; future substantive edits still fail. Repeated migration execution passed without reapplying migrations; targeted migration-runner lint passed.
- Local public-only baseline at five concurrent workers: 100 requests, zero failures, p95 608 ms, maximum 1150 ms. This is not authenticated or hosted capacity acceptance and does not establish a daily-user limit.

## Production readiness acceptance — October 21

- All 34 local Chrome scenarios passed across the six-scenario targeted run (1.8 minutes) and the remaining 28-scenario run (11.2 minutes). This includes real synthetic OTP, role workspaces, admin invitations, account changes, full 5 MiB credential transfer/content rejection, reports/sharing, appearance/accessibility, PWA/offline/update behavior and request protections.
- Typecheck, zero-warning web lint and all 55 unit tests passed. Production dependency audit: zero known vulnerabilities. Optimized web build passed GitHub runs `39555185965` and `39555375841`; no database migrations were changed.
- Android compilation, lint and packaging passed `39554727171` and PR run `39555375990`. The native backup warning is fixed. Sixteen non-blocking Android lint warnings remain in generated unused resources, icon shape/monochrome support and build-tool version suggestions; no claim of zero-warning Android lint or physical-device acceptance is made.
- Local bounded public-load results remain 40 requests/two workers, zero failures, p95 532 ms. No authenticated capacity or daily-user estimate is inferred.
- PR #2 merged as `5a4b1d7bcaff81edd3fe0ca6fdb3bf123b2ef00a`. The public version endpoint matched this SHA and Vercel reported Ready. All 12 hosted OTP/operations/PWA/security scenarios passed in 1.7 minutes. Manual GitHub service-check run `39556419334` passed and explicitly reported databaseReadiness checked. Master web/Android checks `39556223863` and `39556223830` passed. The monitoring schedule remains disabled.


## Production readiness and Android — October 20

- 55 unit tests pass. Initial readiness-query typing was corrected by using the pool's bounded query configuration. Typecheck and optimized build pass; an initial Edge-instrumentation warning was fixed by separating environment-neutral telemetry from Node-only token verification.
- Five HTTP authentication checks passed against the running optimized server. An earlier invocation before server startup failed with connection refused; it was a test-order issue.
- Production release preflight correctly exits nonzero with explicit missing organization, scope, operating and Play evidence. It is not a production-readiness pass.
- Initial Android cloud run `39381424153` failed because the generator selected minimum API 21 while browser-helper 2.7.4 requires API 24. Updated minimum SDK and removed the obsolete manifest package attribute; rerun pending.
- Android cloud run `39381824047` passed compilation, lint, debug APK and unsigned AAB generation. Android lint reported 17 warnings, including backup configuration; explicit native backup/device-transfer exclusions were subsequently added. Run `39554727171` passed with those exclusions. Physical Android acceptance and Play signing remain pending.
- October 21: all 55 unit tests pass; production dependency audit reports zero known vulnerabilities. Six targeted browser checks pass: patient registration/booking/profile/cancellation, provider registration, admin request review, liveness/unauthorized readiness, empty-by-default Android association and authenticated readiness for both restricted database connections.
- Earlier browser runs exposed outdated registration expectations and test-helper races: a transient dashboard URL and Next's route announcer were mistaken for successful sign-in/delivery failure. Tests now complete real OTP and scope delivery errors to main content. The earlier broad run was interrupted after the credential-transfer timeout; remaining journeys are being rerun, not counted as passed.
- Bounded local optimized-server capacity baseline: 40 anonymous GETs, two workers, zero failures, 4.472 seconds total, p95 532 ms, maximum 1418 ms. Four routes: home, services, providers and liveness. This is not an authenticated-load result or a daily-user capacity guarantee.
- Remaining browser and final hosted checks are in progress.

## Automatic OTP and request security — October 19

- Typecheck, zero-warning lint, 48 unit tests and optimized build passed. A new test initially had an inferred HeadersInit type mismatch; using explicit Headers objects corrected it before the final successful typecheck/build.
- All 17 account-security and 11 OTP Neon database checks passed. All five HTTP authentication checks passed against the optimized local server.
- All five PWA Chrome scenarios passed in 13.1 seconds with the new response headers, including offline behavior and update notification preserving an unfinished form.
- Production dependency audit: zero known advisories. Development-only advisories and scope limitations remain documented in [SECURITY_REVIEW.md](SECURITY_REVIEW.md).
- All six targeted security/browser scenarios passed in 3.0 minutes on the optimized local server: invitations, password/email changes, authenticator maintenance, automatic OTP/remembered-device/recovery, request rejection and response headers. The OTP scenario verifies refresh reuse, expiry/resend and a fresh dashboard navigation without clicking the logo. Hosted release validation follows publication.
- Release `fe08464b6956cc25c9f20bb3b2ed416775d90123` passed GitHub checks (run `39290152156`) and deployed Ready (`dpl_GqojRNswB61yVjkgzT9fnnwQJsmw`). The public version endpoint matched that SHA.
- Hosted run: 10 of 11 passed in 3.5 minutes. The account-change test reached automatic sending before its disposable-fixture cooldown acceleration, so the server correctly rejected a rapid repeat request. The helper now prepares only its strictly named synthetic fixture before navigating. Production cooldowns are unchanged. The targeted rerun passed (44.9 seconds for the scenario; 1.1 minutes total). Thus all eleven have passing hosted evidence across runs, not a single uninterrupted pass. Typecheck and zero-warning lint passed after the test-only correction.

## Email OTP — October 19, local acceptance

Release `7dff75f` deployed to https://careathome-platform.vercel.app and the public version endpoint matched the Git merge commit. GitHub checks passed. All four targeted hosted Chrome scenarios passed in 2.4 minutes: administrator invitation/MFA/recipient activation; password and verified-email changes/session retirement; authenticator enrollment/recovery-code replacement/audit; and email verification/wrong-code handling/remembered-device/password recovery. Synthetic tests included mobile automated accessibility checks. This is targeted security acceptance, not a rerun of the entire SRS suite. The owner separately confirmed real Gmail OTP sign-in. Temporary delivery accounts were deactivated and the temporary review alias removed.

- Typecheck, optimized build and 43 unit tests passed, including Gmail transport configuration, encrypted synthetic delivery and denial when the shared send budget is exhausted.
- All 11 OTP database checks and 17 account-security database checks passed with migrations 011–015 applied. Migration 016 adds atomic recovery-code audit recording; the targeted browser test verifies its audit entry.
- All five updated HTTP authentication checks passed: no automatic registration session, unforgeable verification flags, closed bypass endpoints, private-report denial for pending sessions and sign-out invalidation.
- All four targeted browser workflows have passing evidence across the final run and targeted rerun: administrator invitation, password/email changes, remembered-device/password recovery, and authenticator enrollment/recovery-code replacement. The last authenticator test passed in 55.6 seconds, including the audit entry. Earlier runs exposed session rotation and a restricted-role audit write; both were fixed. An interrupted-server run timed out before reaching authenticator enrollment. Initial redirect-timing errors in the test helper were also corrected. Browser traces are disabled to protect verification material.
- GitHub static/unit/build checks pass for 4a52010, including a build without private environment files. The initial CI build exposed credential access before request-time rendering; the OTP page now awaits request headers first.
- The owner privately configured Gmail in Vercel Production. A staged deployment sent a real email to an owner-controlled Gmail alias. After the first code/session expired, a fresh disposable test session sent another code; the owner confirmed successful OTP sign-in on October 19. No secret or code was shared in chat. Public promotion and hosted regression acceptance follow this result. Historical hosted results below describe earlier versions.

## Default dark — October 17

- Typecheck, zero-warning lint, 36 unit tests and optimized production build passed.
- Three targeted Chrome scenarios passed locally in 54.9 seconds: first visit uses dark even with a light device setting; saved preferences and System behavior remain usable; denied storage still defaults dark; the real service-worker offline fallback also defaults dark. Existing tests were updated to exercise a light device without a saved theme.

## Appearance — October 17

- Typecheck, zero-warning lint, 36 unit tests and production build passed.
- Six new Chrome scenarios passed in 4.3 minutes: persistence/system changes/tab synchronization/form preservation; blocked local storage; public pages and modal at 390/1440 widths with automated WCAG A/AA scans; patient/provider/admin dark workspaces and larger-text settings. Mobile modal, homepage and patient settings screenshots were visually reviewed.
- Existing optimized-server suite: 18 of 19 passed in 10.1 minutes. All three role navigation cases now run in dark mode; existing light-mode responsive/accessibility checks remain. Booking, registration, admin queue, report PDF/sharing/revocation and all five PWA cases passed. Offline navigation additionally verifies the selected dark theme.
- The 5 MiB credential scenario timed out after 120 seconds waiting for completion, displaying `Checking your document…` after its transfer phase. This repeats the previously recorded intermittent path; it is not attributed to the appearance change without evidence. The targeted retry completed upload/validation but hit the four-minute test deadline during the private download (download canceled when the test ended). The hosted rerun passed in 25.4 seconds, including byte-exact download and disguised-content rejection. No upload code was changed; local transfer reliability remains an observation to monitor.
- Release `46f241bd35c4c42a317232b11a5b900987edc689` passed GitHub Application checks (run `39026604353`) and deployed Ready (`dpl_9XZ8KVEcfbzCmnwq9hhJqFPUVkW7`). The public version endpoint returned that exact SHA. All twelve targeted hosted scenarios passed: six appearance, five PWA and the credential transfer case. This supplies passing evidence for all 25 browser scenarios across local/hosted runs, not a single uninterrupted full-suite pass.
- Physical-device and broader manual accessibility acceptance remain separate from Chrome emulation and automated scans.

## PWA — October 17

- Standalone TypeScript, zero-warning ESLint, 36 unit tests and optimized production build passed.
- All 19 Chrome scenarios passed in one optimized-server run (3.0 minutes), including the existing patient/provider/admin, upload, PDF, sharing, responsive and accessibility journeys.
- Five new PWA cases passed: manifest/icons/worker headers/version endpoint; iPhone instructions and dismissal/reopening; a simulated native installation event gated by a user click and installed-mode suppression; real-worker offline navigation/reconnection with only the two allowed public resources cached; and release detection that preserves an unfinished form.
- A separate normal (non-incognito) Chrome profile returned an empty `Page.getInstallabilityErrors` list and displayed a real Install app button. Its temporary profile was removed after inspection. The initial incognito diagnostic returned only `in-incognito`, as expected; incognito behavior is not evidence of an app packaging defect.
- Initial floating install-card regression blocked a registration control. Replaced it with an inline panel, then reran the complete suite successfully. This was a UI correction, not a test bypass.
- Physical iPhone/Android OS installation, home-screen icon rendering and lifecycle behavior remain manual device acceptance. The tests simulate iOS identification and a native install response; they do not claim real-device installation.
- Release `7688592` passed GitHub Application checks and deployed Ready (`dpl_5xvavxCNACT4ZBPZbnMxjQXZFGQ6`) to https://careathome-platform.vercel.app. The uncached public version endpoint returned the exact release Git SHA.
- All six targeted hosted Chrome scenarios passed in 30.6 seconds: the five PWA cases plus responsive primary-screen accessibility. This includes a real service worker and offline fallback on the HTTPS production origin. Native iPhone/Android installation remains the physical-device check described above.

## SRS usability review — October 16

- 36 unit tests passed, including rollover dates, timezone conversion and the 180-day booking boundary.
- All 59 live Neon care workflows passed again. No applied migrations changed.
- Zero-warning ESLint and the final optimized production build passed. The build's TypeScript check passed after fixing the booking-status lookup type.
- Initial development-server browser run: the new patient assertion matched both the intended error and Next.js's route announcer; the selector was corrected. Provider sign-in exceeded the test deadline during a slow development run. The run was stopped and switched to the optimized server; neither failure is counted as a pass.
- Optimized-server Chrome suite: 13 of 14 scenarios passed in the main run (5.5 minutes). The address assertion failed after a controlled-textarea update; the address now has a separate explicit label. Its complete patient journey passed on targeted rerun in 31.6 seconds, including past-date rejection, address retention after a rejected server request, successful retry, profile update, cancellation and logout. All 14 scenarios therefore have passing evidence across these runs, not one uninterrupted green run.
- Passing coverage includes 5 MiB private upload/download and disguised-content rejection, provider registration, administrator queue, all three role workspaces, mobile focus trapping/Escape/restore, report PDF/sharing/revocation, invalid provider filters and responsive public layouts. Axe scans found no violations in their configured primary-screen scope; this is not a full manual accessibility certification.
- Five identified historical test-provider accounts and two duplicate test services were deactivated through audited application procedures. Their records remain available. The directory was rechecked and shows the curated demonstration professional and two intended services.
- Release commit `15e79b4` passed GitHub Application checks and deployed Ready on Vercel (`dpl_E65F5RUbXCztpxktih5mjJCTJc8i`). The public alias is https://careathome-platform.vercel.app.
- All seven targeted public Chrome scenarios passed in 1.3 minutes: complete patient registration/validation/rejected-request recovery/profile/cancellation/logout, provider registration, invalid-filter recovery, patient/provider/admin workspaces with mobile keyboard navigation, and responsive primary-screen axe scans. The final provider copy handles singular/plural results correctly. Standalone typecheck, zero-warning lint and the final production build also passed.

## Resume verification

- `npm.cmd run test:storage`: all six scenarios passed, including 5 MiB byte-exact signed upload/download, overwrite denial, private authorization, size bounds and orphan cleanup.
- Public Chrome `credentials.spec.ts`: passed (40.4 seconds; runner 46.6 seconds). Full-size credential upload, byte-exact private download and disguised-content rejection succeeded against https://careathome-platform.vercel.app.
- This is a successful rerun of the previously blocked cleanup scenario, not evidence that an underlying service/network fault was fixed. Earlier timeouts/HTTP 500 responses remain recorded below. No storage implementation or timeout setting changed in this resume.
- GitHub CI passed for cleanup and follow-up commits through 04db270. Applied migrations remain unchanged against the pre-cleanup checkpoint; working tree was clean before this evidence update.

## Cleanup regression

- TypeScript, zero-warning ESLint, 33 unit tests and optimized build passed.
- All 59 live Neon care workflows passed. Applied SQL migrations are byte-for-byte unchanged.
- Production dependency audit: zero known vulnerabilities; development-tool advisories are outside that count.
- Stylesheet extraction preserved parsed CSS rules and declaration order. Homepage visual inspection and responsive/axe checks passed.
- First Chrome run: 11 passed, 2 failed (5 MiB upload remained pending; admin sign-in returned its generic failure message). Separate storage attempts encountered a database connection timeout and then Neon storage HTTP 500 on the large PUT. The admin workspace passed on targeted retry, giving 12/13 successful local scenarios across runs. The large upload retry reached the new explicit timeout message; it is not counted as a successful transfer.
- Added a 90-second browser upload timeout with clear retry guidance. The upload test allows 120 seconds for transfer plus registration; it still requires a successful byte-exact download and rejects disguised content.
- Source-reference scan found no non-route source files without an inbound source import. Exact runtime-secret scan passed. This is a focused cleanup audit, not a proof that every export is necessary.
- Cleanup commit 0ffc743 deployed successfully; GitHub CI passed. All five post-deployment Chrome scenarios passed: patient/provider/admin workspaces and mobile navigation, report/PDF/private-share revocation, and responsive primary-screen accessibility. The public homepage returned HTTP 200.

## Previous public release - October 16, 2026

- 33 unit tests; standalone TypeScript, lint, production build and GitHub CI passed.
- 18 live Neon foundation checks; 59 care workflows using atomic HTTP identity transactions.
- 8 HTTP authentication scenarios, including TOTP/backup codes/logout/rate limiting; 3 encrypted-inbox password recovery scenarios.
- 6 private-storage scenarios including 5 MiB signed upload/download, overwrite denial, unauthorized access and size limits.
- 13 hosted Chrome scenarios passed across corrected runs: patient registration/booking/profile/cancellation/logout, provider registration, admin queue, responsive public pages, protected redirect, all role workspaces/mobile navigation, reports/PDF/sharing/revocation, primary-screen accessibility and 5 MiB credential transfer/content rejection. Hosted receipt PDF also passed.
- An initial hosted PDF failure (missing Playwright runtime file) was corrected and retested successfully.
- Isolated recovery restored a database checkpoint and a separately encrypted object with matching SHA-256. No automatic backup schedule is implied.
- 20 synthetic notification emails were processed into the encrypted development sink. No external messages were sent.

## Performance scope

HTTP adapter, local optimized server: 15 warm sequential requests, median 751 ms, p95 829 ms. Public Vercel from the development laptop: 15 warm sequential requests, median 220 ms, p95 472 ms. These are small single-user measurements, not a concurrent load test. Earlier TCP measurements were median 3353 ms and p95 5358 ms.

## Limits

Chrome coverage is not Firefox/WebKit acceptance. Automated axe checks are not full keyboard/screen-reader accessibility acceptance. Outbound email, backup scheduling and real clinical operations are not complete. Database evidence is distinct from UI acceptance; see the [requirements matrix](REQUIREMENTS_MATRIX.md).
# Account security — October 18

- Typecheck, zero-warning lint, optimized production build: passed.
- Unit tests: 39 passed, including encrypted synthetic mail isolation, refusal of unconfigured real delivery and provider failure handling.
- Neon migration 010: applied successfully. Account security suite: 17 passed (role isolation, MFA, token delivery/expiry/revocation/replay/concurrency, email verification, session ownership and audits).
- Password recovery: all three checks passed. HTTP authentication: all eight checks passed on the separate rerun. The first concurrent run failed at the post-enrollment login assertion; subsequent rapid browser sign-ins returned HTTP 429. Better Auth's existing three-request/ten-second route limit was confirmed in installed source and remains unchanged.
- New Chrome production-browser workflows: two passed in 1.2 minutes. Administrator invitation MFA denial, invitation acceptance, administrator access and link replay rejection; incorrect/correct current password, other-device session invalidation, verified email change and subsequent sign-in; 390px settings overflow and axe checks.
- Initial browser runs failed on ambiguous label/alert selectors, including the hidden Next.js route announcer. Tests now use exact labels/scoped alerts. Valid login retries respect HTTP 429 instead of weakening throttling.
- Real email delivery, physical phone acceptance and complete nonfunctional/SRS acceptance remain pending. All three role workspace regressions passed in 57.1 seconds, including mobile layout, larger text and accessibility scans; the administrator mobile screenshot was reviewed. Release 5a02333 passed GitHub checks and deployed to the public Vercel alias. All five targeted hosted Chrome scenarios passed in 1.4 minutes, including both account-security workflows and the three role workspaces. Public version matched 5a02333f61764af7ea84c5e6450085e71b9fe537.


