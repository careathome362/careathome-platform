# Privacy and deletion preparation — not a published privacy policy

This inventory describes the current demonstration architecture to support the owner's production policy decisions. It is not legal approval, a promise of a retention period, or a completed Google Play Data safety form.

| Data category | Current purpose | Preparation before real-patient launch |
|---|---|---|
| Account name/email, verified mobile number, password hash, role and profile | Authentication, contact and role authorization | Confirm operating organization, contact and lawful processing basis |
| Session/device records, hashed OTP challenges, MFA material | Account protection and recovery | Document expiry, housekeeping, access and incident handling |
| Daily wellbeing check-ins (1–5 score, optional short note) | Patient's own progress view; shared with the professional of a nearby accepted visit only if the patient turns sharing on (views audited) | Decide a retention period; include in data export; confirm consent wording with the client |
| Patient visit address, contact/profile details, bookings | Deliver and coordinate home care | Establish consent, access boundaries and retention schedule |
| Provider profiles, credentials and uploaded documents | Eligibility and human review | Name the verification authority, review process and retention |
| Authored care records, amendments and generated summaries | Care history and reviewed exports | Approve clinical retention and correction/deletion handling |
| Simulated payments/refunds and reviews | Demonstrate finance and feedback workflows | Decide real gateway and moderation scope before activation |
| Support tickets, notifications and security/audit records | Support, reminders and accountability | Assign response ownership and justified retention |
| Report-sharing tokens | Expiring/revocable access to reviewed reports | Confirm sharing consent and recipient-verification policy |

Current processors include Vercel (application), Neon (database/private storage), Gmail SMTP or the configured email adapter, textbee (SMS gateway; sees the SMS text and number when someone picks SMS codes), and GitHub (private source/builds). GitHub is not intended to store patient records or production secrets in source. Android TWA content is rendered by the user's supporting browser. The current mobile package adds no advertising or analytics SDK.

## Export and erasure (built 17 December 2026)

- **Download my data**: Settings, "Your data". JSON of the account, visits, care records, reports, check-ins, payments, support, notifications, chats and security history (professionals: profile, documents list, availability, visits without patient details, earnings, payouts). Audited; one download per five minutes.
- **Erasure request**: when closing the account, tick "Also delete my personal details". An administrator carries it out or refuses it with a reason on "Privacy requests" (migration 047). What is deleted and what is kept is listed in `docs/SECURITY_STANDARDS.md` (17 December). Kept records still need the client's retention periods; nothing is deleted automatically by age yet.
- **Without the app**: `/delete-account` (linked in every footer) emails a one-time link; confirming closes the account and files the same erasure request. Use this URL as the Google Play "account deletion" link.
- **December 18 (migration 057):** the download also includes family invites and followed patients, supplies
  preferences and items, the newer payment details (what you paid, your transaction ID), and for professionals
  their offers' supplies estimates, commission payments and supplies listed. Erasure also deletes family links,
  live-tracking positions, supply notes and questions, and decided commission screenshots. Money records
  (payments, commission payments, supplies billed) are kept as accounting records without the person's name.
- Still open from the list below: processor and backup expiry (point 5).

## Account closure is not account/data erasure

Current closure requires password and OTP, rejects unresolved bookings and administrator handover cases, disables access, retires sessions and preserves care/audit history. Do not label this as complete data deletion.

The production deletion workflow must:

1. Provide discoverable in-app and external-web request routes, including users who no longer have the app.
2. Verify identity without exposing whether an arbitrary email has an account.
3. Track requests, responsible staff, decisions and fulfillment.
4. Delete eligible account-associated data and stored files, and explain justified retained categories and periods.
5. Address processors and backup expiry; avoid restoring deleted data into active service accidentally.
6. Provide confirmation/support and test both authorized and malicious requests.

The owner must approve the organization, support contact, launch jurisdiction and retention/deletion schedule before these become public promises. Existing clinical/audit records must not be bulk-erased based on a guessed policy.

## Play preparation

The Health declaration, Data safety answers, privacy policy, account-deletion URL and store identity must match the actual deployed behavior and configured processors. Test/reviewer accounts must contain synthetic data only. Final signed Android releases must undergo device and Play-track acceptance.

References: [Google account deletion](https://support.google.com/googleplay/android-developer/answer/13327111), [Health declaration](https://support.google.com/googleplay/android-developer/answer/14738291), [Organization account](https://support.google.com/googleplay/android-developer/answer/13634885).
