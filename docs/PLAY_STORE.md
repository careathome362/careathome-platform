# Publishing CareAtHome on Google Play

Written December 22, 2026. The Android app is a Trusted Web Activity: a thin app that opens the website
full screen. Every website update reaches the app at once; a new app upload is only needed when the address,
name or icon changes.

Ready-made store files (screenshots, feature graphic, icon) are in the project folder `play-store/`.

## 0. Before you start
- Domain bought and connected to Vercel (Vercel → Settings → Domains), and `APP_ORIGIN` set to
  `https://<your domain>` in Vercel, then redeploy.
- Google Play developer account ($25 once). A personal account made after November 2023 must run a closed
  test with **at least 12 testers for 14 days in a row** before it can publish to everyone.

## 1. Point the app at your domain (2 minutes, no code)
GitHub → repository → **Settings → Secrets and variables → Actions → Variables**:
- `ANDROID_HOST` = your domain without `https://`, for example `careathome.com`
- The app ID is `app.careathome` (chosen December 22; Google never lets it change after the first upload).
  Leave `ANDROID_APP_ID` unset; it exists only to override this.

## 2. Make your upload key (10 minutes, once)
Google re-signs the app with its own key; you sign uploads with an **upload key**. Keep it and its password safe:
lose it and you must ask Google to reset it.

1. Install Java if you don't have it: https://adoptium.net (Temurin JDK, default options).
2. In Git Bash:
```
cd ~
keytool -genkeypair -v -keystore careathome-upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
base64 -w0 careathome-upload.jks > careathome-upload.txt
```
   Answer the questions (your name and organisation are fine) and choose a strong password.
3. GitHub → **Secrets** (same page, Secrets tab) → New repository secret:
   - `ANDROID_UPLOAD_KEYSTORE_BASE64` = the whole text inside `careathome-upload.txt`
   - `ANDROID_UPLOAD_STORE_PASSWORD` = the password you chose
4. Keep `careathome-upload.jks` and the password in a safe place (password manager plus a USB copy).
   Delete `careathome-upload.txt`.

## 3. Build the app
GitHub → **Actions → Android build → Run workflow**. When it is green, open the run and download
**careathome-android** (Artifacts). Inside: `app-release.aab` (for Play) and `app-debug.apk` (to install on
your own phone for a quick look). Every run gets a higher version number automatically.

## 4. Create the app in Play Console
1. **Create app**: name `CareAtHome`, default language English, App, Free.
2. **App integrity → App signing**: keep "Google manages the app signing key".
3. **Testing → Closed testing → Create track**, add testers (an email list of at least 12 people), upload
   `app-release.aab`, write release notes ("First test release"), save and send for review.
4. Copy the two SHA-256 fingerprints from **App integrity → App signing** (app signing key and upload key).

## 5. Connect the app and the website (so it opens without a browser bar)
Vercel → Settings → Environment Variables (Production), then redeploy:
- `ANDROID_PACKAGE_ID` = `app.careathome`
- `ANDROID_SHA256_CERT_FINGERPRINTS` = both fingerprints from step 4.4, separated by a comma

Check: `https://<your domain>/.well-known/assetlinks.json` shows your app ID and fingerprints.

## 6. Store listing (copy and paste)
**App name:** CareAtHome

**Short description (80 characters max):**
Book verified home nurses and physiotherapists in Peshawar, in a few taps.

**Full description:**
CareAtHome brings verified nurses and physiotherapists to your home.

• Book a home nursing or physiotherapy visit in about two minutes, for yourself or someone you care for.
• Every professional is checked: identity, police certificate, PNMC or council licence and training.
• Choose a professional, or post a request and pick from their offers.
• See when your professional is on the way, on a live map.
• Plan a weekly care course and follow progress after every visit.
• Read care notes, download reports and share them with a doctor.
• Pay the professional directly by Easypaisa, JazzCash, bank transfer or cash, with a receipt.
• Invite family members to follow visits and updates.
• Chat with your professional and the care team; SOS during a visit.
• Sign in with your fingerprint or face. Your records are private and protected.

CareAtHome is a booking and coordination service, not an emergency service. In an emergency call Rescue 1122.

**Category:** Medical. **Contact email:** your support email. **Privacy policy:** `https://<your domain>/privacy`

**Graphics:** `play-store/app-icon-512.png`, `play-store/feature-graphic.png`, and the 8 phone screenshots in
`play-store/screenshots/` (1080 × 1920).

## 7. App content answers (Policy → App content)
- **Privacy policy:** `https://<your domain>/privacy` (fill the organisation name, address and contacts first in
  the app: Brand and features).
- **Ads:** No ads.
- **App access:** Some features need an account. Give the reviewers a test patient login (create one with a real
  email you control) and say "sign-in sends a 6-digit code to the email; use this account's inbox".
- **Content rating:** in the questionnaire choose **"All other app types"**, answer No to violence, sexuality, gambling and drugs; Yes to "users can interact /
  exchange information" (chat with professionals). Expected rating: Everyone / PEGI 3 with "Users interact".
- **Target audience:** 18 and over.
- **News app:** No. **Government app:** No. **Financial features:** None (payments are made outside the app).
- **Health apps declaration:** choose "Healthcare services and management" (booking, care notes). Not a medical
  device; no diagnosis.
- **Data safety** (all data encrypted in transit: Yes; people can ask for deletion: Yes, at
  `https://<your domain>/delete-account`; data is not sold or shared with third parties):

| Data type | Collected | Why | Optional? |
|---|---|---|---|
| Name, email address, phone number | Yes | Account management, app functionality, sign-in codes by SMS | Email or mobile (at least one); mobile required for professionals |
| Address | Yes | App functionality (home visits) | Required for booking |
| Other IDs (CNIC, licence numbers, professionals only) | Yes | Fraud prevention, verification | Professionals only |
| Health info (care notes, wellbeing check-ins) | Yes | App functionality | Check-ins optional |
| Precise location | Yes | App functionality (home pin, professional's live trip) | Optional |
| Photos (profile photo, documents, payment screenshots) | Yes | App functionality, verification | Optional for patients |
| In-app messages | Yes | App functionality | Optional |
| Purchase history (visit payments, receipts) | Yes | App functionality | |
| App interactions / diagnostics | No (no analytics or crash SDKs) | | |

  Service providers that process data for us (hosting, database, email) do not count as "sharing".

## 8. After 14 days with 12 testers
Play Console → **Production → Create release** → add the latest `app-release.aab` → roll out. Then switch the
site to live mode (`docs/LAUNCH_CHECKLIST.md`).

## Updating the app later
Website changes need nothing. To change the address, name or icon: update the variable, run **Android build**
again, upload the new `app-release.aab` as a new release.
