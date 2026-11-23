# Premium redesign — design (approved 23 November 2026)

## Why
The owner wants CareAtHome to look and feel like the best home-care app in Pakistan, final enough
that the design does not need changing later, and easy for everyone to use — including elderly
patients, worried relatives and busy nurses on low-cost Android phones. A full signed-in review
(local review mode, all three roles) found a calm, consistent brand but screens that hide the one
thing each person needs, copy the patient layout for professionals, and repeat filler text.

## Goals
- Each home screen leads with what matters now: the patient's next visit, the professional's next
  patient and waiting requests, the administrator's items needing action.
- Screens are written for the role reading them (a professional never sees "your care professional").
- Phone first: a bottom tab bar, a one-row header, nothing blocking the first screen.
- Easy for everyone: 16 px body text, nothing smaller than 13 px, 44 px touch targets, plain words,
  clear status, every action labelled; English and Urdu; light and dark.
- One consistent system so new screens stay consistent: tokens, page heading, cards, rows, status.

## Non-goals and anti-goals
- No new features or database changes; every existing workflow, rule and test keeps working.
- No decorative effects (gradients, glass, animation for its own sake), no invented claims (no fake
  numbers, phone numbers or reviews), no stock photos of real-looking people.
- Do not weaken safety: SOS stays one tap away during the visit window and clearly red.

## Approaches considered
1. **Restyle only** (tokens and CSS): quick, but leaves the wrong first-read and role mix-ups.
2. **Redesign layouts and copy on the existing components and styles** (chosen): fixes what people
   see first and how each role works, keeps the codebase, routes and tests.
3. **Rebuild the UI on a new component library**: most freedom, but weeks of churn and high risk of
   losing behaviour that tests protect.

## Design
- **Type and spacing:** body 16 px (workspace) with 1.6 line height; small text 13 px; page title
  28 – 32 px; eyebrows only on public pages; 8-point spacing; cards 16 px radius; one primary button
  per area.
- **Shell:** desktop sidebar fits a 600 px-high screen with the account and sign-out pinned; the
  top bar shows the page name, language, display settings, notifications and account. On phones: a
  one-row header and a bottom tab bar — patient: Home, Visits, Messages, More; professional: Today,
  Visits, Earnings, More; administrator: Home, Visits, Professionals, More — with More opening the
  full menu. The "Demonstration" label moves to the footer.
- **Install prompt:** never on the first screen. A small sheet after the second page view on
  public pages; "Install app" stays in the footer and in the More menu.
- **Patient home:** next-visit card first (relative time, professional with verification, address,
  the one action that matters now — pay, message or view), then requests waiting for a professional,
  care-course progress, coming-up list with names, latest updates.
- **Professional home ("Today"):** requests waiting for a reply with respond-by time first, then the
  next patient (name, time, address, Directions, Open visit), the rest of today and the week, earnings
  this week and waiting payout.
- **Visit page:** a status card with plain-language status and a progress line (Requested →
  Confirmed → Started → Completed, or Cancelled); the other person's card (patient sees the
  professional; professional sees the patient and the address with Directions); payment, chat,
  check-in, records and changes below; SOS as a clear red button inside the status card during its
  window; the reference code small and muted; flash messages above everything, one at a time.
- **Lists:** visit rows show the other person's name, date, status and price; messages show
  conversations with messages first; notifications drop the repeated generic body text.
- **Titles:** plain page names (Visits, Care courses, Messages, Care records, Reports, Payments,
  Earnings, Reviews, Help, Notifications, Profile, Settings) with one helpful line each.
- **Public site:** home hero states what, where and how much (from the live service prices), how
  professionals are checked, and how booking works; services show prices; search shows service and
  area first with the other filters under "More filters", and results with initials, profession,
  verification, experience, rating, areas and price from.
- **Administrator home:** "Needs attention" first (open concerns and SOS, visits needing a
  professional, professionals waiting for review, payouts owed), then a compact numbers row.
- **Fixes:** demo checkout layout, payment panel heading, new-booking breadcrumb, stacked notices,
  sidebar overflow on short screens.

## Left to the builder
Exact spacing values, icon choices, component boundaries, and which existing styles to retire, as
long as screens pass the checks: phone (375 px) and laptop (1280 px), English and Urdu, light and
dark, keyboard focus visible, no horizontal scrolling, existing tests updated only where wording
deliberately changed.
