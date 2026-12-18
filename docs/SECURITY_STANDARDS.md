# Security and privacy against recognised standards

A self-assessment of CareAtHome against the frameworks a health and home-care platform is usually
measured by. It records what the code does today (master after `feat/premium-phase1`, 16 December
2026) and what is still open. It is **not** a certification or legal opinion: an external audit,
a penetration test and legal advice are needed before real patients use the service.

| Framework | Why it applies | Status |
|---|---|---|
| [OWASP ASVS 5.0](https://owasp.org/www-project-application-security-verification-standard/) | The usual checklist for web application security, Level 2 for apps holding personal health data | Most Level 2 controls in place; gaps listed below |
| [OWASP Top 10 (2025)](https://owasp.org/Top10/) | The most common web risks | Each item addressed below |
| [OWASP MASVS](https://mas.owasp.org/MASVS/) | The Android app is a Trusted Web Activity around the PWA | Storage and network controls inherited from the web app |
| HIPAA Security Rule safeguards | US law; not binding in Pakistan, but the reference model for health data | Used as a design guide only |
| GDPR principles (Art. 5, 25, 32) | International privacy baseline; privacy by design | Used as a design guide only |
| Pakistan Personal Data Protection Bill (draft) and PECA 2016 | Local law for a Peshawar service | Follow the enacted text before launch; legal review needed |
| ISO/IEC 27001 and 27799 (health) | Organisational security management | Out of scope for code; needs an owner and policies |

## OWASP Top 10 (2025)

| Risk | How CareAtHome handles it |
|---|---|
| A01 Broken access control | Every table has PostgreSQL row-level security; the app connects as restricted roles and sets the signed-in identity per request. Writes go only through checked SQL functions. Tests: `tests/db/cross-account.test.ts`, `tests/db/request-matrix.test.ts`, `tests/db/profile-photos.test.ts`. |
| A02 Security misconfiguration | Strict response headers (below), no `X-Powered-By`, production builds refuse a local database, the service worker has its own tighter policy. |
| A03 Software supply chain | Exact dependency versions and a lockfile; the checks workflow now fails on high or critical advisories in production dependencies (`npm audit --omit=dev`); updating dependencies is still a manual step. |
| A04 Cryptographic failures | TLS everywhere (HSTS, `upgrade-insecure-requests`); Neon encrypts data at rest; email codes are HMAC-hashed; development mail is AES-256-GCM encrypted; backups are encrypted with a passphrase (`docs/BACKUP.md`). |
| A05 Injection | Parameterised SQL only; the data client allows only listed tables and functions; React escapes output; zod validates inputs. |
| A06 Insecure design | Threat-driven rules in the database (visit decisions, price offers, SOS, cancellations); an SRS traceability matrix (`docs/REQUIREMENTS_MATRIX.md`). |
| A07 Authentication failures | Better Auth with 12–128 character passwords, email one-time codes on every new device, optional authenticator app and passkeys (device-bound or synced, user verification required; administrators add one only straight after an authenticator sign-in), 30-minute idle sessions, per-account and per-network throttles. |
| A08 Software or data integrity failures | Server actions with built-in origin checks; uploads re-encoded or checked server-side; signed, short-lived storage URLs. |
| A09 Logging and alerting failures | `audit_log` for privileged and account actions (now including profile photo changes); telemetry hook in `src/instrumentation.ts`. Alerting to a person is still open. |
| A10 Mishandling of exceptional conditions | Database errors are mapped to safe messages (`action-errors.ts`); raw errors are never shown. |

## ASVS 5.0 by chapter (Level 2 focus)

| Chapter | In place | Open |
|---|---|---|
| V1 Encoding and sanitisation | React output encoding; parameterised SQL; WebP re-encoding of photos strips hidden content | — |
| V2 Validation and business logic | zod validation in server actions; database `check` constraints; business rules in SQL functions | — |
| V3 Web frontend security | CSP restricting scripts, frames, forms and connections to this site; `frame-ancestors 'none'`; `nosniff`; COOP/CORP same-origin; outside links can no longer place notices on trusted pages | Done 17 Dec: per-request nonce with `'strict-dynamic'`, no inline scripts or handlers |
| V4 API and web service | Body size limits on auth and share endpoints; JSON only where needed | General per-route rate limit |
| V5 File handling | Credential files: type and 5 MB limits, private bucket, signed 2-minute upload / 1-minute download URLs. Photos: 5 MB, decoded and re-encoded to 512 px WebP, EXIF/GPS removed, stored privately, served with `default-src 'none'; sandbox` | PDFs with active content refused and photos rebuilt (17 Dec); an antivirus scanning service is still open |
| V6 Authentication | Strong password rules, OTP on new devices, TOTP, passkeys, recovery codes, breach-resistant throttles | Breached-password check |
| V7 Session management | 30-minute sessions refreshed per minute, sign out other devices, sessions retired on account changes | — |
| V8 Authorisation | RLS per role (patient, professional, admin, doctor, owner); admin-only functions check the role in SQL | — |
| V9 Self-contained tokens | Not used for sessions | — |
| V10 OAuth and OIDC | Google sign-in (hidden until keys exist) with fixed callback URLs | — |
| V11 Cryptography | Platform TLS and Neon at-rest encryption; HMAC for codes; AES-GCM for development mail | Key rotation runbook |
| V12 Secure communication | HTTPS only, HSTS two years with subdomains | HSTS preload submission once the final domain is fixed |
| V13 Configuration | Secrets only in environment variables; none in Git history (checked 15 Dec) | — |
| V14 Data protection | Care details never in push previews; reports shared by expiring links; `Cache-Control: no-store` on auth and private files | Data retention schedule |
| V15 Secure coding and architecture | Typed code, zero-warning lint, 500+ unit and database tests, browser tests | — |
| V16 Security logging | Audit log for privileged actions | Central log shipping and alerts |
| V17 WebRTC | Not used | — |

## Health privacy principles (HIPAA safeguards, GDPR, PDPB)

| Principle | How it shows up |
|---|---|
| Minimum necessary | Professionals see only their own patients' visits; the business overview shows totals only; push notifications carry titles, never care details. |
| Access control and unique identity | One account per person, role-based rules in the database, admin actions audited. |
| Audit controls | `audit_log` and `booking_history` keep who did what and when; record amendments keep the original. |
| Integrity | Care records are append-only with amendments; payments and payouts are ledger entries. |
| Transmission security | HTTPS with HSTS; signed URLs for files. |
| Privacy by design and default | Photos optional; location only when the person taps to share it; AI summaries off until the client consents. |
| Data subject rights | Download my data (JSON, audited, every role); closing an account can ask for erasure, carried out or refused by an administrator, audited (`docs/PRIVACY_DATA_INVENTORY.md`). Retention periods still need the client's decision. |
| Breach readiness | Encrypted backups and a restore drill; an incident owner and notification process are still needed. |

## Changes in this release

- **Content-Security-Policy** now also limits scripts, styles, images, fonts, connections, workers, frames and form targets (previously only objects, framing, base URL and forms). Closes the "CSP does not restrict script sources" item from 24 November and 16 December.
- **HSTS** (two years, subdomains), **Cross-Origin-Opener-Policy** and **Cross-Origin-Resource-Policy** `same-origin`, `X-DNS-Prefetch-Control: off`, `X-Permitted-Cross-Domain-Policies: none`, `Origin-Agent-Cluster`, and a wider Permissions-Policy.
- **Notice spoofing fixed**: `?message=` and `?error=` are dropped unless the request comes from the app itself (`Sec-Fetch-Site: same-origin`), apart from three fixed return notices (payment provider and an old recovery link). Closes the 16 December "notice spoofing" item. Test: `tests/unit/notice-proxy.test.ts`.
- **Profile photos** are optional, professional-only, re-encoded server-side, size-checked twice (app and database), audited, and visible only where the verified profile is. Tests: `tests/unit/profile-photo.test.ts`, `tests/db/profile-photos.test.ts`.

### 17 December (premium phase 2)
- **Public profiles** (`provider_profile`, `provider_reviews`, `provider_open_times`, migration 043) are read-only `SECURITY DEFINER` functions limited to Verified, active professionals, the same rule as search. Reviews return only stars, words and month: never the patient's name or id (minimum necessary, GDPR art. 5(1)(c)). Free times show when someone is free, never who booked them. Review lists are capped at 20 and free times at 40 rows. Tests: `tests/db/public-profiles.test.ts`.
- **Booking times from a profile** arrive as a `start` query value that only pre-fills the form; the visit is still checked in full by `request_booking` (eligibility, notice, 180-day limit).

### 17 December (premium phase 3)
- **Wellbeing check-ins** (migration 044) are patient-reported, non-clinical health information. Stored in the `private` schema with no table grants; reached only through `SECURITY DEFINER` functions. Private by default (privacy by design, GDPR art. 25). Sharing is the patient's explicit choice, limited to the professional of an accepted visit within 30 days before / 14 days after it, limited to the last 14 days (minimum necessary), and every professional view is written to `audit_log` (HIPAA audit controls). Turning sharing on or off is audited. Patients can delete all their check-ins (right to erasure). Tests: `tests/db/wellbeing.test.ts`, `tests/e2e/progress.spec.ts`.

### 17 December (premium phase 4)
- **Admin search** (`admin_search`, migration 045) is administrators only, takes 2-100 characters, escapes `LIKE` wildcards, returns at most 8 rows of each kind, and writes `admin_search` to `audit_log` for every query (HIPAA audit controls; access to personal data is traceable).
- **Bulk support status** (`admin_bulk_support_status`) is administrators only, accepts 1-100 ids and only the three known statuses, and audits each changed conversation separately. The server action also checks the ids are UUIDs (zod).
- **Mark all as read** (`mark_all_notifications_read`) changes only the caller's own notifications.
- Tests: `tests/db/admin-console.test.ts`, `tests/e2e/admin-console.spec.ts`.

### 17 December (security before real patients)
- **Nonce-based Content Security Policy** (`src/lib/security/csp.ts`, set by `src/proxy.ts` on every page): scripts run only with this page view's random 128-bit nonce (`'strict-dynamic'` for the scripts they load), `script-src-attr 'none'` blocks inline handlers, no `'unsafe-inline'` for scripts. API answers get `default-src 'none'`. Every page is now rendered per request (needed for a fresh nonce). Tests: `tests/unit/csp.test.ts`, `tests/e2e/csp.spec.ts` (a script slipped into the HTML without the nonce is refused). OWASP ASVS V3, Top 10 A03.
- **Download my data** (`my_data_export`, migration 046; `POST /api/account/export`, same-origin only): one JSON file per request, audited, at most one every five minutes. Professionals get their own account, work and earnings data, but not patients' health records or addresses (minimum necessary). No secrets or stored files. GDPR art. 15/20, HIPAA right of access.
- **Erasure requests** (migration 047): closing an account can also ask for deletion. An administrator carries it out on "Privacy requests" (or refuses with a recorded reason); both audited. Deleted: name, email, sign-in methods, photo, phone numbers, home address and location, emergency contacts, check-ins, notifications, devices, CNIC/registration, payout details, credential files. Kept under "Deleted account": visits, care records, reports, payments, earnings, support, concerns, chats, audit log. GDPR art. 17, Google Play account deletion.
- **Upload checks** (`src/modules/verification/document-safety.ts`): PDFs with JavaScript, launch actions, attachments, rich media, XFA forms, automatic actions or encryption are refused (escaped names and compressed streams are checked too). Photos are decoded and rebuilt, so data hidden in or after the picture, and GPS/EXIF, is dropped. OWASP file upload guidance, ASVS V5/V12.

### 17 December (compliance finishing)
- **Automatic sign-out** (`src/components/idle-guard.tsx`): after 15 minutes without activity for professionals and administrators, 30 for patients; activity in any tab counts. A warning two minutes before offers "Stay signed in" (WCAG 2.2.1). The server session is signed out, not just hidden. HIPAA 164.312(a)(2)(iii) automatic logoff, ASVS 3.3. Test: `tests/e2e/compliance.spec.ts`.
- **Account deletion without the app** (`/delete-account`, migration 048): a public page, linked in every footer, emails a one-time link (30 minutes, stored only as a hash, carried in the URL fragment so it never reaches logs). It answers the same whether or not the address has an account, limits requests per network (5 a minute) and per account (3 an hour), refuses administrator accounts, and confirming is a POST so email scanners cannot trigger it. Confirming closes the account and files an erasure request. Google Play account deletion policy, GDPR art. 17.
- **Security alerts** (migration 049): administrators get a notification and an email when an administrator is invited or joins, a role or the service settings change, someone asks for deletion, sign-ins are being refused by the rate limit (at most one alert an hour), or one person views personal information 40 times in an hour. Alerts carry no personal details. HIPAA 164.308(a)(1)(ii)(D) activity review and (a)(6) incident response; ASVS 7.2.
- **Dependency updates** (`.github/dependabot.yml`): weekly grouped npm updates, monthly GitHub Actions and Android Gradle updates, each through the CI checks. OWASP A06, ASVS 15.2.

## Still open before real patients

1. ~~Nonce-based CSP~~ done 17 December.
2. External penetration test (dependency updates automated 17 December).
3. Central logging, and a named incident-response owner (security alerts to administrators added 17 December).
4. Data retention schedule (client decision; export and erasure built 17 December), and a published privacy notice reviewed by a lawyer against the enacted Pakistani law.
5. An antivirus scanning service for uploaded documents (active-content checks and photo rebuilding are in place).
