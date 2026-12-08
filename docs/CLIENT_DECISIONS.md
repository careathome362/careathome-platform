# Decisions for the client — December 9, 2026

Everything the SRS (v1.1, 40 pages) asks for is built, including the optional items, except SMS. These are the
choices that only the client can make. Nothing below is decided in code: each item is either switched off until
the client says yes, or kept as built until the client says remove it.

## 1. Features switched off until a key or approval arrives

| Feature (SRS) | State | What the client decides | What we need |
| --- | --- | --- | --- |
| AI-written report summaries (FR-056 – FR-058, FR-063) | Built, off | Whether patient visit notes (with names and ids removed) may be sent to Anthropic's Claude to write the summary | An Anthropic API key, and the client's consent wording. Without it the labelled template summary is used. |
| Google sign-in and Google photo | Built, button hidden | Whether to offer "Continue with Google" | A Google OAuth client id and secret (steps in `LOCAL_RUNBOOK.md`) |
| Phone notifications (FR-076, web push) | Built, on once the keys are in Vercel | Nothing, unless the client prefers not to offer it | Done: keys generated and kept private |
| SMS notifications (FR-076) | Not built | Whether SMS is wanted at all, and which Pakistani provider (cost per message) | A provider account and budget |

## 2. Optional roles (SRS 2.3)

Doctors and a platform owner can now be given accounts. An administrator changes a fresh patient account's role
in People and access (password and email code needed).

- **Doctor:** reads only reports a patient chose to share with that doctor's email, until the patient's chosen
  date (up to 30 days). The patient sees when it was first opened and can stop sharing at any time.
- **Platform owner:** sees totals only (people, visits, completion and cancellation rates, ratings, payments,
  last six months). No names, addresses or care records.

The client decides: who the platform owner is, and whether doctor accounts should be offered at launch.

## 3. Features built beyond the SRS (kept, for the client to keep or remove)

Care-course chat, safety check-ins and SOS, concerns and moderation, open requests with professional offers,
gender preference, passkeys (fingerprint/face sign-in), Urdu, dark mode, installable app (PWA), professional
earnings and payouts, suggested professionals with scores, and the reliability board. Removing any of them is a
small, separate change.

## 4. Policies the SRS leaves to the client

| Topic | Why it matters | Suggested starting point (for discussion only) |
| --- | --- | --- |
| Data retention | How long care records, reports, chats, audit logs and documents are kept, and what is deleted when an account closes | Keep care records and audit logs for the period Pakistani health regulators require; delete chats and support messages after 2 years; delete closed accounts' profile details after 90 days |
| Emergency contacts (FR-010) | SRS says "subject to supervisor approval" | Record the supervisor's approval, or switch the field off |
| Credential checks | Who in the client's organisation verifies nurse and physiotherapist registrations (PNMC, PPTA) | Name the reviewer role and checklist |
| Backups (NFR-016) | Neon keeps a short restore history automatically; longer history costs money | Daily backup kept 30 days; restore drill every quarter |
| Payments | The demo uses simulated payments; real money needs a provider contract | Safepay or JazzCash/Easypaisa, see `PAKISTAN_PAYMENTS.md` |
| Commission | Currently 0% during launch | The client's percentage and start date |
| Operating organisation and contact | Shown on the privacy page and in emails | Legal name, address, support email and phone |

## 5. Acceptance still needs people

Automated checks now cover every role in Chrome (all 15 journeys pass) and WCAG 2 AA scans of every main screen
in light and dark (all pass). In the Safari engine on Windows, 8 of 15 journeys pass; the rest stop at the test
tool's sign-in-code step or freeze in Playwright's Windows build of WebKit, so they need a check on a real iPhone
or Mac. Firefox would not start on the test laptop. Still needed: the client's acceptance walk-through (SRS
section 9), a real iPhone/Mac and Firefox check, a test with a real screen reader, and Urdu wording reviewed by a
native speaker.
