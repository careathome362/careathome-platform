# Security reviews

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
