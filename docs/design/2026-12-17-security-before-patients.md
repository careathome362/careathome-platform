# Security before real patients (17 Dec 2026)

The last in-scope items on the "Still open before real patients" list in `docs/SECURITY_STANDARDS.md`.

## Nonce-based Content Security Policy
- `src/proxy.ts` now runs on every page (not API routes, build files, the service worker or files) and
  sends a policy with a fresh random nonce. Next.js puts the nonce on its own scripts; the root layout
  puts it on the one inline script (appearance). Injected scripts and inline handlers are refused.
- Cost: every page is rendered per request instead of some being prebuilt. They were small public
  pages; the difference is a few milliseconds.

## Download my data
- Settings, "Your data", "Download my data": a JSON file. Audited, one per five minutes, same-origin
  POST only. Migration 046.

## Delete my data
- Settings, "Close your account" has a new tick box: "Also delete my personal details". The account is
  closed at once; the deletion request goes to administrators.
- Admin menu "Privacy requests": "Delete personal details" (with a confirm sheet) or "Refuse" with a
  reason. Deleted documents are removed from storage too. Migration 047.

## Upload checks
- PDFs: refused if they contain scripts, launch actions, attachments, rich media, XFA forms, automatic
  actions or a password. Photos (JPEG, PNG): rebuilt by the server, which drops hidden data and GPS.

## Waiting for the client
- Retention periods (how long kept records stay) and an antivirus service; see `CLIENT_DECISIONS.md`.

## Checks
Typecheck, lint, 574 unit and database tests, new `csp`, `data-rights` browser tests, and the existing
browser suites.
