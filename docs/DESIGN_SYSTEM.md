# Design system

The premium redesign (23 November 2026, [design](design/2026-11-23-premium-redesign.md)) is the
standard for every screen. New screens reuse these pieces instead of inventing new ones, so the app
stays consistent without redesigning later. Source: `src/styles/premium.css` (loaded last); older stylesheets remain for pieces it does not restyle.

## Principles
- **What matters now comes first.** Every home leads with one card for the next thing to do: the
  patient's next visit, the professional's requests and next patient, the administrator's items
  needing action.
- **Written for the reader's role.** A professional never sees "your care professional"; a patient
  never sees operational wording. The app is English only.
- **Plain words.** Page titles are names ("Visits", "Payments"), with one helpful sentence below.
  No slogans as titles, no repeated filler, no invented numbers, reviews, phone numbers or claims.
- **Easy for everyone.** Body 16 px, nothing below 13 px, inputs 16 px and 48 px tall, buttons and
  tabs at least 44 px, visible keyboard focus, colour never the only signal.
- **Calm and flat.** Solid surfaces, hairline borders, one soft shadow in light mode, no gradients
  or glass. Red is reserved for danger and SOS.

## Tokens (light / dark)
All tokens live in one file, `src/styles/tokens.css` (imported first). Never hard-code a colour.
- Colour: `--ink`, `--ink-2`, `--ink-3` (text, strongest to quietest) · `--canvas` (page), `--card`,
  `--card-2` · `--line`, `--line-2` · `--brand`, `--brand-hover`, `--brand-soft`, `--brand-soft-2`,
  `--brand-text`, `--on-brand` · `--warn-*` · `--danger-*` · `--star` (rating gold). The public site's
  older names (`--background`, `--foreground`, `--muted`, `--primary`, `--border`, `--surface`…) are
  kept in the same file.
- Shape: `--r-ctl` 12 px, `--r-card` 16 px, `--r-tile` 20 px, `--r-pill` · `--shadow-1` (cards),
  `--shadow-2` (raised: booking summary, book card), `--shadow-bar` (bars fixed to the bottom).
- Spacing: `--space-1` … `--space-10` on a 4 px grid. Type: `--fs-xs` 13 px … `--fs-3xl` 36 px.
- Motion: `--t-fast`, `--t-med`, `--ease-out`.
Dark values are set under `html[data-theme="dark"]` in the same file.

## Frame
- Desktop: 252 px sidebar (role label, menu, "Install app", account and sign-out pinned at the
  bottom), 64 px top bar with the page name, language (patients and professionals), display
  settings, notifications and account.
- Phone (≤ 760 px): one-row top bar (page name, language, notifications) and a bottom tab bar —
  patient Home · Visits · Messages · More; professional Today · Visits · Earnings · More;
  administrator Home · Visits · Professionals · More. More opens the full menu.
- The install offer never covers the first screen: from the second public page view it appears as a
  slim bottom banner (title, one line, Install or "How to install", close). The full step-by-step
  sheet opens only from that button or from "Install app".
- Public pages on phones keep their links in a menu sheet (Menu button beside Appearance);
  "My care space" is the last, filled item.

## Building blocks
| Piece | Class / component | Use |
|---|---|---|
| Page heading | `PageHeading` | Plain title, one sentence, at most one primary action |
| Card | `Panel` (`id` for anchors such as `#pay`, `#chat`) | Every grouped section |
| Next-thing card | `.hero-visit` with `.when`, `.person`, `.facts`, `.hero-actions` | Top of each home |
| Rows | `.row-list` > link with `.row-main` (strong + span) and `.row-end` | Lists of visits, updates |
| Needs attention | `.attention` (links with count, label; `.urgent`, `.warn`) | Administrator home |
| Small numbers | `.mini-stats` | Two to four figures |
| Visit status | `.status-card` + `VisitProgress` (Requested → Confirmed → Started → Completed / Cancelled) | Top of the visit page; SOS sits inside |
| Notices | `.notice`, `.notice.error`, `.request-callout` | One message at a time, above the heading |
| Buttons | `.primary-link` (one per area), `.light-link` (secondary), `.text-link` | |
| Status | `Badge` | Translated status with tone |
| Time | `whenText` / `whenLabel` | "Today, 7:00 PM", "In 20 min", "Tomorrow, …" |
| Directions | `directionsUrl(address, area)` | Opens the phone's maps app |
| Account | `AccountMenu`, `AccountPhoto` | Photo (or initials) button and Google-style account card |
| Person | `Avatar` (`name`, optional `userId`, `size` small / normal / large / xl) | A professional's photo when they added one (`/api/photos/<id>`), otherwise initials on one of five tints chosen from the name |
| Empty state | `Empty` with `kind` (messages, calendar, courses, money, reviews, records, reports, bell, support, safe, chart, search, inbox) | Spot illustration, one line, optional next action |
| Inbox | `.inbox` > `.inbox-row` (avatar, name, time, preview, unread count) | Messages: conversations first; unused chats in a compact "Start a conversation" list |
| Figures with trend | `TrendTile`, `Sparkline`, `MonthBars` (`src/components/trend.tsx`) | Change against the previous period; small trend line; side-by-side monthly bars above the same table |
| Settings groups | `.settings-jump`, `.settings-group`, `.settings-group-title` | Jump chips and headed groups instead of one long page |
| Booking success | `.booked-card` | Shown once after a patient sends a request: check mark, what happens next |
| Chips | `Chip`, `ChipLink`, `ChipRow` (`src/components/ui/chip.tsx`) | Specialties, areas, durations; `ChipLink` and `button.chip` (44 px, `aria-pressed`) for free times and quick dates |
| Rating | `Stars` (`src/components/ui/stars.tsx`) | Five stars to the nearest half; the label is what screen readers hear |
| Choice tile | `ChoiceTile` (`src/components/ui/tile.tsx`) | Large tile around a native radio: services and visit type in the booking flow |
| Trust fact | `Fact` | Number + caption (years, visits completed, reviews, member since) |
| Public profile | `/providers/[id]` (`src/styles/profile.css`) | Hero with photo, facts, about, services, next free times, reviews, sticky book card; a bottom "Book" bar on phones |
| Booking flow | `.booking-layout`, `.step-progress`, `.time-picker`, `.booking-summary` (`src/styles/booking.css`) | Same four steps; tiles, one-tap times, live summary; Back / Continue stick to the bottom on phones |
| Sheet | `Sheet` (`src/components/ui/sheet.tsx`), used by `ConfirmAction` and visit cancellation | Native dialog: bottom sheet on phones, centred card elsewhere |
| Swipe row | `SwipeRow` | Touch-only swipe left to run the row's first form (mark read); the button stays |
| Pull to refresh | `PullToRefresh` (in the workspace frame) | Installed app only; `router.refresh()` |
| Haptics | `haptic("tap" / "success" / "warning")` (`src/lib/haptics.ts`) | Android vibration, off with reduced motion |
| Progress | `ProgressRing`, `FeelingPicker`, `FeelingChart` | Patient progress page (`src/styles/phase3.css`) |
| Brand art | `NursingArt`, `PhysioArt`, `WelcomeArt` (`src/components/brand-art.tsx`) | Decorative scenes in brand colours on service cards and the sign-in page (`src/styles/phase4.css`) |
| Admin search | `#admin-search` in the top bar, `/dashboard/search` | Press `/` to focus; results grouped by kind |
| Bulk bar | `.bulk-bar`, `SelectAll`, `.bulk-check` | Sticky bar to act on many rows; checkboxes join the form by its `form` attribute |
| Sign-in buttons | `.social-button`, `GoogleMark`, `PasskeySignIn` | Google and fingerprint first, then email |

## Motion
Short and soft (`--t-fast` 140 ms, `--t-med` 260 ms, `--ease-out`). Content rises 8 px into place,
buttons press to 97 %, cards lift their shadow on hover, the booking check mark draws itself. Motion
moves things but never fades text, and all of it is off under "reduce motion". Source:
`src/styles/polish.css` (loaded after `premium.css`).

## Checks for every changed screen
Phone (375 – 390 px) and laptop (1280 px); light and dark; no
sideways scrolling; keyboard focus visible; loading, empty and error states present. The local
review mode (`docs/LOCAL_RUNBOOK.md`) runs every role's screens on this computer.
