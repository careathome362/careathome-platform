# Premium phase 3: progress view and phone feel (17 Dec 2026)

Plan: "CareAtHome premium UI/UX plan" items B5 and B6. B4 (live "on the way" tracking) is outside the
SRS and shares professionals' location, so it waits for supervisor approval.

## B5 Patient progress view (`/dashboard/progress`, patients only)
- "How are you feeling today?": five faces (native radio buttons), an optional 280-character note, one
  check-in per day (saving again replaces it). Clearly non-clinical, with the Rescue 1122 line.
- "How you have felt": two-week line chart with gaps for missed days, this week's average in words and
  the change against last week. The chart has a one-sentence text alternative.
- Care courses as progress rings (done / planned, percent, link to the course).
- The three latest visit notes as cards, with the professional's photo, linking to the care timeline.
- Sharing: off by default. When the patient turns it on, the professional of an accepted visit (from 30
  days before to 14 days after it) sees the last 14 days on the visit page. Every view is audited. The
  patient can stop sharing or delete all check-ins at any time.
- Data: migration 044 (`private.wellbeing_checkins`, functions only, no table grants).

## B6 Phone feel
- `Sheet` (`src/components/ui/sheet.tsx`): a native `<dialog>` that is a bottom sheet with a handle on
  phones and a centred card elsewhere. Used for every "are you sure" action (`ConfirmAction`) and for
  cancelling a visit. Focus stays inside; Escape, the close button or a tap outside closes it.
- Pull to refresh in the installed app (standalone display and the Android app; browsers already have
  their own). It reloads the page data, not the whole page.
- Swipe a notification left to mark it read on touch screens; the button stays for everyone else.
- Haptics: a short vibration on buttons, choices and sheets, a stronger one for SOS, on Android only and
  never with "reduce motion" (`src/lib/haptics.ts`).
- Branded loading splash (pulsing app mark) instead of plain "Just a moment" text. The Android app's
  own splash is already set in `mobile/android/twa-manifest.json`.
