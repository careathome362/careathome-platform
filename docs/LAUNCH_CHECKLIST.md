# First public launch checklist

Written December 18, 2026, with the launch-finishing branch (`feat/launch-ready`). The app's features are
complete; these are the steps to switch from the demonstration to real users. Play Store, the domain and
paid services are planned separately. Google Play steps: [PLAY_STORE.md](PLAY_STORE.md).

## 1. After every merge
- `npm ci` when dependencies changed, then `npm run db:migrate` with `.env.neon` (Vercel does not run migrations).

## 2. Admin set-up (in the app)
- **Collections → Our accounts:** CareAtHome's Easypaisa, JazzCash and bank (IBAN) accounts for commission.
- **Payouts → Change the commission:** the percentage (a raise needs 7 days' notice).
- **Collections → Supplies → Price guide:** check the usual prices for your city.
- **Settings:** response times, price range and cancellation rules.

## 3. Real email
- Set `EMAIL_DELIVERY=gmail` (with `GMAIL_USER`, `GMAIL_APP_PASSWORD`) or `resend` (with `RESEND_API_KEY`,
  `EMAIL_FROM` on your own domain) in Vercel. A domain sender is better for delivery than Gmail.

## 4. Switch to live mode
- Vercel → Settings → Environment Variables: `NEXT_PUBLIC_APP_MODE=live`, and `APP_ORIGIN` set to the public
  address (your domain once bought). Redeploy.
- This removes "Demonstration · Synthetic data" labels, updates the page description and lets search engines
  list the public pages (home, services, professionals, help, privacy, delete account). The workspace stays private.

## 5. Remove demonstration data (launch day, cannot be undone)
- The synthetic demo accounts (`*@careathome.test`), their visits and the demo professional profiles must be
  removed or deactivated before real patients sign up. Do this together, with a backup taken first.

## 6. Privacy page details (needed for Play Store too)
- The operating organisation's legal name, address, support email and phone.
- Retention periods for care records, chats, audit logs and documents (see `CLIENT_DECISIONS.md` section 4).

## 7. Account security (owner, 15 minutes)
- Two-step sign-in (authenticator app) on GitHub, Vercel, Neon, the Gmail used for sending, Cloudflare/registrar.
- Unique passwords for each, kept in a password manager.
- Rotate the Neon owner password and `BETTER_AUTH_SECRET` once before launch if they were ever shared
  (changing `BETTER_AUTH_SECRET` signs everyone out once).
- GitHub → Settings → Code security: turn on secret scanning and push protection.

## 7a. SMS codes (docs/PHONE_SIGN_IN.md)
- Testing: your own SIM through the textbee app; add it in **Settings > SMS codes** and send a test SMS.
- Before public launch: switch to a local OTP SMS package (personal SIM bundles are for personal use and can be
  blocked). Keep a backup sender, and set the daily limit to what your package allows.

## 8. Safety net
- Backups: add the GitHub secrets in `docs/BACKUP.md` so the daily backup workflow runs; run the Restore drill
  workflow once and note the result.
- Alerts and uptime: `ALERT_EMAIL` in Vercel and `SERVICE_ORIGIN` + `OPERATIONS_MONITORING_ENABLED` in GitHub
  (`docs/MONITORING.md`).
- A named person for support and incidents, watching Collections, Concerns and Privacy requests daily.
- Independent security test before handling real patient data at scale.

## Built-in protections already on
- Abuse limits on support, chat, uploads and visit requests; sign-in and email-code limits.
- Download my data and erasure covering every feature.
- Commission pause at 3 unpaid visits; supplies flagged above the usual price.
