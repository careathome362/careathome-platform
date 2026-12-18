# Supervisor's requested changes (sign-off, 17/12/2026)

Mr Tanveer Malik kept three features "with changes". This note records what changed and why.

## 1. Commission the administrator can raise and lower over time

Before: one number in Settings, changed at once for every new booking.

Now (migration `052_commission_schedule.sql`, Payouts → Commission):

- Every rate is a dated entry in `private.commission_rates` with a reason. Today's rate became the first entry ("Launch rate"), so history is complete.
- The administrator schedules a change: new rate, start date, reason (shown to professionals). Password and email code are asked, like other money settings.
- **A raise needs at least 7 days' notice**; a cut can start at once. Only one change can wait at a time, and it can be cancelled before it starts.
- Verified professionals get a notification when a change is scheduled or cancelled, and see it on Earnings.
- Each booking still copies the rate in force when it is booked (`snapshot_commission` now uses `private.commission_at(now())`), so a change never alters visits already booked.
- Every change and cancellation is written to the audit log (`commission_changed`).
- The Payouts panel shows the rate in force, a worked example on a real service price, the waiting change, and the full history.

## 2. Fingerprint or face sign-in for everyone, on phones and computers

- The "Sign in with fingerprint or face" button now shows on every browser that supports passkeys, not only devices with a built-in sensor. On a computer without one, the browser offers Windows Hello / PIN / screen lock, a security key, or a QR code to use a phone.
- Saved passkeys appear in the email field's autofill where the browser supports it.
- Passkeys require a discoverable credential and user verification (fingerprint, face or PIN); a sign-in without verification is refused on the server.
- New passkeys are named after the device ("Android phone · Chrome", "Windows · Edge") so people can tell them apart in Settings.
- **Administrators** can now use passkeys too. They add one only within 10 minutes of a sign-in that used their authenticator code; a passkey sign-in then counts as two-factor (it proves the device and the person).

## 3. Installable app that is fast, reliable and professional

- The service worker keeps the app's built files (content-hashed, never changed) after first use, so the app opens fast and does not re-download them; icons, pictures and fonts load from the cache and refresh in the background. Caches are capped and cleared on each new version.
- Navigation preload removes the worker's start-up delay on every page.
- Pages, API answers, uploads and photos of people are **never** cached; offline, a calm offline screen is shown, which reopens the app by itself when the connection returns.
- The install manifest uses the new colours and adds shortcuts (long-press the icon): My visits, Book a visit, Notifications.
- The existing install offer and "new version ready" refresh banner are kept.
