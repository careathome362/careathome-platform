# Compliance finishing (17 Dec 2026)

## Automatic sign-out
- After 15 minutes of no activity (professionals, administrators) or 30 minutes (patients), the
  workspace signs out. Two minutes before, a dialog asks "Are you still there?" with "Stay signed in"
  (focused) and "Sign out now". Activity in any open tab keeps every tab signed in.
- After sign-out the sign-in page says why.

## Delete your account (public)
- `/delete-account`, linked in the footer of every public page: enter the email address, receive a
  one-time link, confirm. The account closes at once; an administrator then deletes the personal
  details from "Privacy requests". Visits that are not finished must be finished or cancelled first.
- Give this address to Google Play as the account deletion URL:
  `https://<your site>/delete-account`.

## Security alerts
- New administrators, role and settings changes, deletion requests, many refused sign-ins and unusual
  bursts of data viewing reach every administrator as a notification and an email.

## Dependency updates
- Dependabot opens update pull requests (npm weekly; GitHub Actions and Android monthly). Turn on
  "Dependabot alerts" and "Dependabot security updates" in the repository's Settings, Code security.

## Checks
Typecheck, lint, 582 unit and database tests, new `compliance` browser test, existing browser suites.
