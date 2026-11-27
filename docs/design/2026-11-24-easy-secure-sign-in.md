# Easy, secure sign-in — design (for the owner's approval, 24 November 2026)

## Why
The owner wants signing in and creating an account to be as easy and fast as the best apps, without
weakening security, and wants the account to feel personal: the person's real Google photo in a small
circle that opens their account settings, the way a Google account does. CareAtHome holds care
records, addresses and payments, and many users are elderly patients, relatives and busy nurses on
Android phones in Pakistan.

## What we found (research summary)
- Leading booking and care apps abroad (Zocdoc, Care.com) offer one-tap Google or Apple sign-in and
  codes instead of passwords; Pakistani and Indian booking apps (oladoc) lean on phone number plus a
  text-message code.
- About 92% of phones in Pakistan run Android, which comes with a Google account.
- NIST SP 800-63B-4 classes text-message codes as "restricted"; PTA repeatedly warns about scams that
  trick people into reading out codes. Text or WhatsApp codes also cost money per sign-in.
- Passkeys (fingerprint or face) succeed far more often than passwords with codes and are faster
  (FIDO Passkey Index), and there is no code to steal or read out.
- Today CareAtHome uses email and password (12+ characters) plus an emailed 6-digit code on every new
  device ("remember this device" for 30 days); administrators also need an authenticator app; 30-minute
  sessions; rate limits. The sign-in library (Better Auth 1.7) supports Google sign-in itself; passkeys
  need its official passkey package. `identity_users.image` already exists.

## Goals
- **One tap with Google** to sign in or create an account; new accounts answer one question first:
  "patient or family member" or "care professional (nurse or physiotherapist)".
- **Fingerprint or face next time:** after a sign-in, offer to add a passkey; later sign-ins need no
  password and no code.
- **Email and password stays** for people without Gmail, unchanged (password + email code).
- **Account photo and menu:** the Google photo (or initials) in a round button at the top right on
  every workspace screen, phone and desktop; it opens a Google-style account menu.
- **A "Sign-in and security" area** in Settings to see and manage how you sign in.

## Non-goals
- Phone-number sign-in by text or WhatsApp (a recovery channel after roadmap 1.6, not a main sign-in).
- Sign in with Apple (needs a paid Apple developer account; about 8% of phones) and Facebook.
- Uploading your own photo (needs file storage on the live site; can come later).
- Changing how administrators sign in.

## Anti-goals
- Never let Google sign-in take over someone else's account, and never let it create or reach an
  administrator account.
- Never weaken what an email-and-password sign-in requires.
- Never ask people to read out or type codes they did not request; never send a code by text message.

## Approaches considered
1. **Google first, passkeys next, email kept (chosen by the owner).** Free, fastest for nearly every
   Android user, no codes for Google or passkey sign-ins, strongest protection against code scams.
2. **Phone number plus text code first (oladoc style).** Familiar, but costs money per sign-in, is the
   scam-prone method and needs an SMS or WhatsApp provider.
3. **Email code only plus Google and Apple (Zocdoc style).** Simple, but email-only access is weaker for
   medical records and Apple sign-in needs a paid account.

## Design

### Sign-in page (`/auth`)
```
[ G  Continue with Google ]
[ 👆 Sign in with fingerprint or face ]      (shown when the device supports passkeys)
───────────── or ─────────────
Email ______   Password ______   [ Sign in ]
Create an account · Forgot password?
```
- **Continue with Google** signs in an existing account. If no account exists for that Google email,
  the person is taken to account creation with Google already chosen (nothing is created silently).
- **Fingerprint or face** uses a passkey saved on this device or in the person's Google account.
- Email and password works exactly as today, including the email code on a new device.

### Creating an account (`/auth?mode=register`)
1. "Who is this account for?" — **Patient or family member** · **Care professional** (then Nurse or
   Physiotherapist).
2. **Continue with Google** (one tap) — or fill in name, email and password as today.
3. Google accounts land in the workspace straight away; professionals land on their verification
   checklist. The role chosen in step 1 is fixed when the account is created and cannot be supplied or
   changed by the browser afterwards.

### When a code is still needed
| Sign-in | Email code? | Why |
|---|---|---|
| Google | No | Google has verified the person (often with its own 2-step check) |
| Passkey | No | A passkey is device possession plus fingerprint or face — stronger than a code |
| Email and password | Yes, on a new device | Unchanged |
| Administrator | Password, email code and authenticator, as today | Google and passkeys are not accepted for administrator accounts |

### Linking Google to an existing account
- If a Google email matches an existing patient or professional account **whose email has already been
  confirmed**, Google is linked and the person is signed in; the account owner gets an email: "Google
  sign-in was added to your CareAtHome account".
- If the existing account's email was never confirmed, nothing is linked: the person is asked to sign in
  with their password first (this blocks someone pre-registering another person's Gmail address).
- Administrator email addresses are refused for Google sign-in with a plain message.
- Only Google accounts with a verified email are accepted. Requested Google information: name, email and
  photo only (`openid email profile`).

### Passkeys
- After any successful sign-in on a phone or computer that supports passkeys, a one-time card offers:
  "Sign in with your fingerprint next time?" → **Turn on** · **Not now**. Not shown again for 30 days
  after "Not now".
- Settings → Sign-in and security lists passkeys (device name, date added, last used) with **Remove**.
- Adding a passkey requires a recent sign-in (within 10 minutes) and sends an email notice.

### Account photo and menu (all workspace screens)
- Top bar, far end: a 40 px round button with the Google photo, or initials on a soft brand colour when
  there is no photo. Accessible name: "Account menu for {name}".
- Clicking opens a menu card:
```
        (photo 64 px)
        Ayesha Khan
        ayesha@gmail.com · Patient
   [ Manage your account ]          → Settings
   ─────────────────────────────
   My profile
   Language: English / اردو
   Display: light, dark or system
   Help and support
   ─────────────────────────────
   Sign out
```
- Opens and closes with click, Enter or Space; Escape and clicking outside close it; focus moves into the
  menu and back to the button; works right to left in Urdu; on phones it opens as a sheet from the top.
- On phones the top bar becomes: page name · notifications · account photo (language and display move
  into the menu); on desktop language and display stay in the bar too.
- The sidebar's account row shows the same photo.

### Settings → Sign-in and security
- **Google:** "Connected as ayesha@gmail.com" with **Disconnect** (only allowed when the account also
  has a password or a passkey, so nobody locks themselves out), or **Connect Google**.
- **Fingerprint and face (passkeys):** list, **Add**, **Remove**.
- **Password:** set or change (a Google-only account can add one).
- **Signed-in devices:** the existing session list and "sign out everywhere".
- **Photo:** "Use initials instead of my Google photo" switch.

### Photo privacy
- The Google photo address is stored with the account and shown from Google's image server with
  `referrerPolicy="no-referrer"`; it refreshes on each Google sign-in. Turning the photo off clears it.
- The privacy notice gains a line: what Google shares (name, email, photo), why, and how to turn it off.

### Owner setup (one-time, about 10 minutes, guided)
- Create a Google Cloud "OAuth client" for CareAtHome (free) with the consent screen name, logo and
  privacy-notice link; allowed return addresses for `http://localhost:3000` and
  `https://careathome-platform.vercel.app`.
- Put `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in the ignored local env files and in Vercel — never
  in chat. Until then the Google button is hidden and everything else works.

## Constraints
- Better Auth 1.7 Google provider; passkeys through the official `@better-auth/passkey` package (new
  dependency) with a new authoritative migration for its table and grants; restricted database roles
  and RLS stay as they are.
- The Content-Security-Policy keeps `form-action 'self'`: the Google redirect must be started by the
  browser (not by submitting a form to Google).
- Every new line in English and Urdu; screens follow `docs/DESIGN_SYSTEM.md`.
- No secrets in Git or chat; local review mode used for testing; nothing pushed without the owner.

## Calls made while writing this (owner to check)
- The Google photo is shown only to the account owner (top bar, menu, sidebar), not to the other
  person in a visit. Showing professionals' photos to patients is a separate, later feature with consent.
- "Confirmed email" means `emailVerified` is true; it is set when the person first enters an email code,
  if it is not already.
- "Forgot password?" also works for a Google-only account (it sets a first password by email).
- Passkeys and Google sign-in are offered to patients and professionals only.

## Left to the builder
- How the chosen role reaches account creation (for example a short-lived, signed, http-only cookie read
  when the account is created), as long as the browser cannot change it.
- How Google and passkey sessions are marked as verified, and how administrator accounts are refused.
- Passkey names, menu animation, exact spacing.
- Tests: unit tests for linking rules, role carry-over, administrator refusal and the verified-session
  rule; database tests for the passkey table's access rules; browser tests for the menu (keyboard,
  Urdu, phone) and the passkey card using a virtual authenticator. Real Google sign-in is checked by
  hand once the owner's key exists.

## After this
A full security review of the whole app (sign-in, sessions, access rules, payments, uploads, headers)
and an alignment check of every screen on phone, tablet and laptop in both languages.
