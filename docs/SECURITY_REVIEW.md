# Security reviews

## December 22, 2026 — full pre-launch audit against the standard frameworks (`feat/security-audit`)

Scope: the whole application at master `e8a0714` plus `feat/app-home`, on a local copy (PostgreSQL 16, all 58
migrations, synthetic accounts). Method: automated scanners, a framework-by-framework review, database
privilege sweep and hands-on attacks against the running app. A thorough review, not a certified penetration
test: no one can promise an application cannot be hacked, but every known class of attack below was checked.

### Automated scans
| Tool | Result |
|---|---|
| `npm audit` (all and production) | 0 known vulnerabilities |
| gitleaks (all 206 commits) | No real secret; 1 hit is a test fixture value |
| Semgrep (JavaScript, TypeScript, secrets, GitHub Actions rule sets) | Code hits all reviewed: HTML in PDFs and emails is escaped, no injection; actions were not pinned (fixed) |

### Framework coverage
| Framework | Area | Status |
|---|---|---|
| OWASP Top 10 (2025) A01 Broken access control | Row-level rules on every table, role checks on every page and API, other people's files/receipts/reports refused | Held (attack tests) |
| A02 Security misconfiguration | Nonce CSP, HSTS, frame, referrer, permissions and isolation headers; no CORS; no stack traces | Held |
| A03 Software supply chain | Lock file, Dependabot, audit gate in checks; **GitHub Actions now pinned to commit SHAs, checkout without stored credentials** | Fixed |
| A04 Cryptographic failures | TLS only, secrets in env, HMAC-hashed throttle keys, AES-256-GCM test inbox, encrypted backups | Held |
| A05 Injection | Parameterised SQL and RPC only, zod validation, escaped HTML in PDFs/emails, React output | Held |
| A07 Authentication failures | Email code or passkey for every sign-in, TOTP for admins, 12+ characters; **breached-password check; 20 tries an hour per account** | Fixed |
| A08 Integrity | Server actions with origin checks, signed upload URLs, sandboxed file responses | Held |
| A09 Logging and alerting | Audit log, security alerts, error alert emails, no personal data in logs | Held |
| A10 Exceptional conditions | Error screens report safely; database errors never shown | Held |
| OWASP ASVS 5.0 V6 Authentication | 6.2.12 breached passwords and 6.3.1 slow brute force were the gaps | Fixed |
| ASVS V7 Sessions | 24 h limit, idle sign-out, revoke on password change, HttpOnly/Secure/SameSite cookies | Held |
| ASVS V5 Files | Size limits, re-encoding of images (pixel limits), private bucket, no-sniff and sandbox headers | Held |
| OWASP API Security Top 10 | Object-level checks on every id, rate limits on auth, support, chat, uploads, bookings | Held |
| OWASP MASVS (Android app) | No backup, no cleartext traffic, minified release, only required parts exported, verified site link | Held |
| CWE Top 25 | XSS, SQLi, CSRF, path traversal, missing authorization, unrestricted upload: all probed | Held |
| Health data privacy (HIPAA-style safeguards, Pakistan PECA 2016 / draft data protection bill) | Least privilege, audit trail, download my data, erasure, encrypted backups, family never sees address | Held |

### Found and fixed
| # | Severity | Issue | Fix | Proof |
|---|---|---|---|---|
| 1 | Medium | New, changed and reset passwords were not checked against known breached passwords (ASVS 6.2.12, NIST 800-63B). | Have I Been Pwned range check (only 5 hash characters leave the server) on sign-up, password change, recovery and admin invitations; on for Vercel. | `breached-password.test.ts` |
| 2 | Medium | Sign-in throttling was 5 tries a minute per account, which still allows about 7,000 slow guesses a day (ASVS 6.3.1). | Extra limit of 20 tries an hour per account and action on the hosted site; old counters are deleted daily. | `request-security.test.ts` |
| 3 | Medium | GitHub Actions used movable version tags and kept a token in the checkout (supply chain, OWASP A03). | Every action pinned to a commit SHA; `persist-credentials: false`. Dependabot keeps the pins current. | workflow files |

### Probed and held (December 22)
Cross-site sign-in post (403), CORS (no headers), open redirects (none), path traversal and SQL in ids (404/401),
cron and readiness without secrets (503/401), oversized bodies (413), CSP refusing injected scripts, other
patients' data, family names as text, data download and erasure, file and receipt access. Database sweep: every
`public` table has row-level security except the sign-in tables, which only the separate authentication role can
reach; every privileged function has a fixed search path; anonymous visitors can read only public profiles,
services, public settings and the brand.

### Still open (owner actions and accepted limits)
- **Accounts are the biggest risk now:** turn on two-step sign-in for GitHub, Vercel, Neon, Google (Gmail) and
  the domain registrar, and use unique passwords. See `docs/LAUNCH_CHECKLIST.md`.
- Rotate the Neon owner password and `BETTER_AUTH_SECRET` once before launch if they were ever shared or pasted.
- Independent penetration test before handling real patient data at scale; Vercel free plan has no WAF.
- CSP keeps `unsafe-inline` for styles (React style attributes); styles cannot run code.

## December 18, 2026 — launch finishing (`feat/launch-ready`)

- New abuse limits (migration 057, closes the "no caps on support/chat/upload" item from Dec 16): 10 support
  requests a day, 40 support replies an hour, 60 chat messages per 10 minutes, 20 document uploads a day and
  60 single visit requests a day per account. Administrators and system jobs are not limited.
- Attack tests for supplies (`tests/db/visit-supplies.test.ts`): other patients and professionals cannot
  read, add, remove, approve or question a visit's items or see its payment details; prices are bounded.
- Download my data and erasure now cover family access, commission and supplies (`tests/db/data-export`,
  `tests/db/erasure`).
- Live mode (`NEXT_PUBLIC_APP_MODE=live`): removes demo labels and lets search engines list public pages only;
  `/dashboard`, `/api`, `/auth` and `/share` stay disallowed in robots.txt.
- Still open: per-email sign-in lockout relies on Better Auth's limits and the network OTP limit; nonce CSP
  keeps `unsafe-inline` for styles; independent penetration test before real patient data.

## December 18, 2026 — attack test of the new features (`fix/security-test-dec18`)

Scope: a local copy (PostgreSQL 16, S3-compatible bucket, synthetic accounts) after live tracking, family
access, wellbeing check-ins, the admin console, data download, erasure requests, scheduled commission,
passkeys for everyone and the faster installable app. Method: database calls as patients, professionals,
family members and strangers against each other's trips, family links, check-ins, photos and exports;
non-admin calls to every admin tool and commission function; unauthenticated and signed-in requests to every
API route; forged cross-site download; follower view for people who never invited you; script in family
names; dependency audit; response headers. A focused test, not a certified penetration test.

### Found and fixed
| # | Severity | Issue | Fix | Proof |
|---|---|---|---|---|
| 1 | Medium | Family followers watching live tracking also received the patient's saved home pin, although family must never see the address. | `trip_for` returns the home pin only to the patient, the visit's professional and administrators. | `security-attacks.test.ts` |
| 2 | Low | After a patient's account was closed, accepted family members could still list the patient's visits and trips. | `private.follows` requires the patient's account to be active. | `security-attacks.test.ts` |
| 3 | Low | Inviting, removing and inviting the same person again could flood them with "invited you" notifications. | At most 10 family invitations per patient per day. | `security-attacks.test.ts` |
| 4 | High (functional) | The commission form's email code was never sent ("too many requests"). | Fixed separately in migration 053, with a test that every code purpose is allowed by the database. | `otp-purposes.test.ts` |

### Held
Trip sharing and stopping by anyone but the visit's professional; strangers and other professionals
watching a trip; unverified emails taking family invitations; followers changing levels or seeing the family
list; wellbeing reaching anyone but the visit's professional (and only when shared); non-admins scheduling or
cancelling commission or using admin search, bulk support and erasure tools; professionals seeing which admin
set a rate; patient photos reaching professionals, family or the public; data download holding anyone
else's data; all API routes without a session; other people's files, photos, receipts and reports; the
download from another site; admin pages for patients; script in family names (shown as text). Production
dependency audit: 0 known advisories. Proof: `security-attacks.test.ts`, `security-probes.spec.ts`.

### Still open (unchanged)
Cancelling a waiting commission change needs only the admin session (no password and email code), as
it can only lower risk. The offline screen is a static file without its own CSP (it holds no personal data).
`unsafe-eval` in the CSP appears only under `next dev`, never in production builds.

## December 16, 2026 — standards pass with premium phase 1 (`feat/premium-phase1`)

Mapped the app against OWASP ASVS 5.0, the OWASP Top 10 (2025) and health privacy principles in
[SECURITY_STANDARDS.md](SECURITY_STANDARDS.md). Fixed: the Content-Security-Policy now restricts
script, style, image, font, connection, worker, frame and form sources; added HSTS and
cross-origin isolation headers; outside links can no longer place `?message=` / `?error=` notices on
trusted pages; the checks workflow fails on high or critical production advisories (two were
fixed). New optional profile photos are re-encoded server-side and visible only with the verified
profile. Still open: nonce-based CSP, penetration test, alerting, retention and erasure.

## December 16, 2026 — hands-on attack test (master `e31a2e7`)

Scope: a local copy with PostgreSQL 16 and an S3-compatible bucket, synthetic accounts for every role (two patients, two nurses, a physiotherapist, the administrator, a doctor and an owner). Method: 44 database calls against another patient's visit, payment, record and report as each of six other accounts; every workspace page and private download as each non-admin role; password-only sessions; sign-up field injection; password guessing; cross-site form posts; SQL-like input in search; stored script in names and chat. A focused test, not a certified penetration test.

### Found and fixed
| # | Severity | Issue | Fix | Proof |
|---|---|---|---|---|
| 1 | Low | The sign-up endpoint accepted a photo address (`image`), so a new account could point its own avatar at any web address. | Sign-up refuses an `image` field; photos come only from a connected Google account. | `security-boundaries.spec.ts` |
| 2 | Low | The care-course date preview passed browser input straight to the database and could show raw database error text. | Input is checked first; only the four schedule rules are shown. | code review; `npm test` |
| — | Test | The concern test picked the wrong form when a visit also shows "Report this chat". | The test uses the visit's own form. | `concerns.spec.ts` |

### Checked without findings
- No account could see or change another account's bookings, payments, records, reports, chats, emergency contacts or verification data (new `tests/db/cross-account.test.ts`).
- Admin, doctor and owner screens show "not available" to every other role; other people's visit and course pages show no details.
- A password-only session (email code not entered) gets no private pages or files; restricted auth endpoints answer 403.
- Server actions refuse posts from another website; cron, readiness and webhook refuse missing secrets.
- Stored `<img onerror>` / `<svg onload>` in a name and a chat message rendered as plain text; PDFs and emails escape values.
- Five wrong passwords a minute per email, then 429. Session cookie is HttpOnly and SameSite=Lax.

### Known low risks, not changed
- `?message=` and `?error=` in a link are shown on the page as text, so a crafted link could show a misleading notice (no script runs). Fixed later on December 16: notices from outside links are dropped (`src/proxy.ts`).
- Someone who keeps guessing a person's password blocks that person's sign-in for a minute at a time (the per-email limit).
- Support requests, chat messages and upload slots have no per-hour cap.
- The Content-Security-Policy still does not restrict script sources (noted on November 24). Fixed later on December 16, see above.

## November 24, 2026 — whole-app review (branches up to `feat/easy-sign-in`)

Scope: everything built since the October release — booking decisions, care courses, chat, concerns, gender choice, visit safety, verification, Urdu, payments ledger, the premium redesign, local review mode and the new sign-in (Google, passkeys, account menu). Method: read the new database functions (identity and role checks, grants), every new server action and API route, the auth configuration and its library's linking and two-factor code paths, HTML/PDF output, secrets in tracked files, and the production dependency audit. A focused engineering review, not a penetration test.

### Found and fixed (commit `0a9d52e`)
| # | Severity | Issue | Fix | Proof |
|---|---|---|---|---|
| 1 | High | Passkey registration accepted a session that had passed the password but not the email code, so someone who knew only a password could add their own passkey and then skip the code. | Registration needs a session with `emailOtpVerified`, created within 10 minutes, and never an administrator. | `passkeys.spec.ts` (password-only session gets 403); `sign-in-rules.test.ts`. |
| 2 | Medium | Google was a "trusted provider", which makes the library link a Google login to an existing account even when Google has not verified that email. | No trusted-provider shortcut: linking needs Google's verified email and a confirmed local email; new Google accounts need a Google-verified email. | `sign-in-rules.test.ts`. |
| 3 | Medium | The authenticator-app step runs only for email sign-in, so Google sign-in skipped an authenticator the person had turned on. | Accounts with an authenticator must use password and code; passkeys remain allowed (strong second factor). | `sign-in-rules.test.ts`. |
| 4 | Medium (business logic) | With live payments switched on, the demonstration checkout could still mark a visit paid without money moving. | `PAYMENT_MODE=safepay_live` offers no demonstration methods and the server refuses them. | `payments-ledger.test.ts`. |

### Checked without findings
- Application queries: values are parameterised; table, column and function names are allow-listed (`data-client.ts`).
- New database functions check the caller or delegate to private functions that do; each feature has PGlite permission tests.
- Workspace pages check the role server-side; admin detail pages refuse other roles.
- Daily job: constant-time secret check, refuses when unset. Receipts and reports escape all values before PDF rendering; the only raw-HTML use is the static appearance script.
- No secrets in tracked files (only placeholders in `.env.example`); `npm audit --omit=dev`: 0 vulnerabilities on November 24.

### Before real users
- Run migrations 018 – 029 and the browser suites on a Neon branch, then production.
- Add the Google OAuth key; check a real Google sign-in end to end.
- Keep `PAYMENT_MODE` on simulation until merchant accounts are live; then `safepay_live` disables the demonstration checkout.
- Consider a stricter Content-Security-Policy (script and image sources) as defence in depth.

## October 19, 2026

Scope: automatic sign-in email verification, dashboard transition, public request boundaries, authentication throttling and browser restrictions. This is a focused engineering review of the synthetic demonstration, not a penetration-test certification or a guarantee against every attack.

## Changes

- Sign-in codes send automatically. Refresh reuses a delivered, unexpired challenge bound to the same account and session; expiry enables an explicit resend. Verification remains single-use with server-enforced attempt limits. Parallel initial requests remain subject to the database cooldown.
- Successful verification loads a fresh dashboard document, discarding prefetched pending-session routes. The informational sign-in email runs after the response, so SMTP latency does not block the dashboard.
- Authentication JSON is limited to 8 KiB and share requests to 1 KiB, counting actual stream bytes rather than trusting Content-Length. Existing 6 MiB server-action uploads retain their separate limits and validation.
- Password-check throttling uses the session identity; extra email/token fields cannot choose another bucket. MFA disable and recovery-code generation join the protected operations. Hosted authentication additionally shares a database-backed 60-attempt/minute source-IP budget across accounts and operations, alongside the existing account and Better Auth limits. This is not a general application-wide traffic limiter.
- Global response headers prohibit framing, embedded objects, foreign form destinations and unused camera/microphone/location/payment/USB permissions. The service worker retains its more restrictive policy. Authentication session responses explicitly prohibit caching.

## Existing protections checked

Database tests exercise privileged-role separation, invitation authority, ownership, audit records, session retirement, recipient/action/context binding, five-attempt exhaustion, expiry, revocation and concurrent OTP consumption. HTTP checks cover forged assurance fields, direct sensitive-auth endpoint bypass and private report access before verification. Browser tests cover account changes, invitations, MFA, remembered devices and recovery. Exact results and release status are in [TEST_RESULTS.md](TEST_RESULTS.md).

The production dependency audit reported zero known advisories on October 19. This does not establish absence of vulnerabilities. Previously recorded development-only ESLint transitive advisories remain tracked in [EMAIL_OTP.md](EMAIL_OTP.md); an incompatible major-version downgrade was not applied.

## Remaining work and limits

- The baseline CSP does not yet restrict all script sources. A nonce-based strict script policy needs a separate rendering, caching and PWA compatibility pass.
- Configure and exercise scheduled database/object backups, retention, restore monitoring and reminder workers. The prior isolated restore drill is not a scheduled backup service.
- Establish ongoing abuse/error monitoring and an incident response owner; assess WAF/rate-limit behavior under realistic shared networks and distributed abuse. Multi-user NATs share the hosted source budget.
- Complete physical iPhone/Android acceptance, broader browser/manual accessibility checks and measured load tests. No claim of complete SRS acceptance is made.
- Gmail inbox placement is controlled by recipient filtering. The configured sender works, but guaranteed inbox delivery and production-scale transactional delivery are not established.
- Existing staged-policy legacy sessions expire under the 24-hour application limit; new sessions explicitly require the OTP policy. Clinical production use, real payments and external AI remain outside this demonstration's accepted scope.

## References

- [OWASP authentication guidance](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html)
- [OWASP credential-stuffing prevention](https://cheatsheetseries.owasp.org/cheatsheets/Credential_Stuffing_Prevention_Cheat_Sheet.html)
- [Vercel request headers](https://vercel.com/docs/headers/request-headers)
- [Next.js response headers](https://nextjs.org/docs/app/api-reference/config/next-config-js/headers)

Framework behavior was also checked against the installed Next.js documentation before implementation.
