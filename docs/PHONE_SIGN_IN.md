# Phone number sign-up and SMS codes

## Current mode: required mobile number, email codes (migration 061, December 28)

Supervisor-approved. SMS is switched off (no budget), but every patient and professional gives an
**active mobile number** with their email:

- **Sign-up:** name, email, "Your active mobile number" (Pakistani 03xx) and password are required, plus
  the box "I agree CareAtHome and my care professional may call me on this number about my care". The code
  goes to the email. If the email **or** the number is already on an account, no account is made; the
  message doesn't say which.
- **Sign-in:** unchanged: email, password, email code.
- **Accounts without a number** (older accounts, Google sign-ups) get a one-time "Add your active mobile
  number" screen before the workspace opens. Administrators are not asked.
- **Settings > Your mobile number:** change it with the password and an email code.
- **Visits:** the patient may give a "Contact number for this visit" (empty = account number). From the
  moment the professional accepts until a day after the visit, the professional sees a **Call patient**
  button and the patient a **Call professional** button. Nobody else sees them; administrators always do.
- **Administrators:** People and access shows every number with a call link, search by number, and
  **Free this number** for a number typed by mistake (audited; the person is asked again next sign-in).
- One number = one account, enforced by the database (verified or not). Numbers are not SMS-verified.
- Download my data includes the number, the agreement time and visit contact numbers; erasure removes them.

The SMS feature below is still in the code; an administrator can switch it on in **SMS codes**.


Added December 24 (migration `059_phone_sign_in.sql`).

**Switched off by default (migration 060, December 25):** no SMS budget yet. While off, sign-up, sign-in,
password reset and Settings are email only, exactly as before, and professionals are approved without a
mobile number. An administrator turns it on in **SMS codes > Mobile number sign-in** (password only).

## What people see

- **Sign-up:** email, mobile number, or both (at least one). Pakistani mobiles only (03xx); typed any way
  (0300 1234567, +92 300…, 92300…), stored as `+923001234567`. Nurses and physiotherapists must give a mobile.
  With both, the person picks where the first code goes (Email or SMS).
- **One number or email = one account.** A verified number can't be used by another account. A number that
  is changed or removed stays reserved for 30 days. Emails are compared without case.
- **Sign-in:** "Email address or mobile number" + password, then the code screen. People with both contacts
  choose Email or SMS each time; the screen remembers the last choice.
- **When SMS fails:** the screen says so straight away and offers **Send it to my email instead**. After a
  minute without the SMS it offers the same. If SMS is off or paused, only email is offered.
- **Forgot password:** type the email or the mobile number; the code goes there.
- **Settings > Your mobile number:** add or change the number (password + SMS code to the new number).
  Home shows "Add your mobile number" (optional for patients, required for professionals before approval).
- **Android one-tap fill:** the SMS ends with `@<site> #<code>` so Chrome offers the code above the keyboard.
- **Sign-in alert:** an in-app notice (and email if the account has one) for each new sign-in, naming the device
  and whether an email or SMS code was used.

## Security rules

- SMS codes never approve administrator actions; administrators always get codes by email.
- Limits per number: one per 60 s, 3 an hour, 5 a day; 10 an hour per network; daily total (default 300,
  set in the app). Email codes have their own separate limits.
- 3 failed sends in a row pause SMS automatically and email `ALERT_EMAIL`; people get email codes meanwhile.
- Optional Cloudflare Turnstile check before an SMS, only when traffic looks wrong (3+ SMS from one network in
  an hour, or half the daily total used) and only when `TURNSTILE_SITE_KEY` + `TURNSTILE_SECRET_KEY` are set.
- Sender API keys are stored encrypted (AES-256-GCM, key derived from `BETTER_AUTH_SECRET`) and never shown.
- Codes are hashed like email codes; every SMS verification, sender change and pause is in the audit log.
- Download my data includes the number; erasure removes it.

## Administrator: Settings > SMS codes

- **Senders:** add a textbee phone (name, device ID, SIM 1/2, API key). Adding or changing a key needs your
  password + an email code.
- **Switch:** make any sender Active (sends everything) or Backup (tries straight away when Active fails),
  Off or Delete. Needs only your password, so a broken SIM is swapped in seconds.
- **Test SMS**, **SMS on/off**, **daily limit**, and today's numbers (codes, sent, failed, left) with each
  phone's last-online time.

## Setting up the testing phone (textbee)

1. Install the textbee app on an Android phone with the SIM (from textbee.dev), sign in, allow SMS.
2. Battery: set textbee to **Unrestricted**; keep the phone charged and on Wi-Fi or data. The screen can be off.
3. In the textbee dashboard copy the **API key** and **device ID**.
4. In CareAtHome: **Settings > SMS codes > Add a sender**, then **Switch > Active**, then **Send a test SMS**.

Notes: the free textbee plan allows about 300 SMS a month. textbee sees the message text and number. A SIM shows
its own number as sender (messages start with "CareAtHome:"); a branded sender name needs a business SMS
package. Personal SIM bundles are for personal use: move to a local OTP package before public launch (add it as
a new provider adapter in `src/modules/sms/`).

## Testing without a SIM

Numbers 0300 0000000 to 0300 0000999 never reach a phone: their SMS go to the private test inbox as
`923000000xxx@sms.test` and skip limits. Browser tests: `tests/e2e/phone-sign-in.spec.ts`.
