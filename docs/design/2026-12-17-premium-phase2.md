# Premium phase 2: design system, professional profiles, booking flow (17 Dec 2026)

Plan: "CareAtHome premium UI/UX plan" items B1–B3. Phase 1: `2026-12-16-premium-phase1.md`.

## B1 Design system clean-up
- `src/styles/tokens.css` is now the only place tokens are defined (colour, shape, shadow, spacing,
  type, motion; light and dark). The token blocks in base, appearance, accessibility, premium and
  polish were moved there unchanged, so every existing screen computes the same values.
- New shared pieces in `src/components/ui/`: `Chip`/`ChipLink`/`ChipRow`, `Stars`, `ChoiceTile`,
  `Fact`, styled in `src/styles/components.css` using tokens only.

## B2 Rich professional profiles
- New public page `/providers/[id]`: photo (or initials), verified and document-check badges, rating,
  areas; facts (years, visits completed, reviews, member since); about, specialty chips,
  qualifications; services with price, duration and Book; next free times (tap to start a request at
  that time); rating breakdown and recent reviews (anonymous); sticky book card, and a bottom bar on
  phones. The find page links each card to the profile.
- Data: migration 043 (`provider_profile`, `provider_reviews`, `provider_open_times`).

## B3 Booking flow
- Same four steps and rules. Step 1 uses tiles with icons, duration chips and price. A progress line
  sits on top. Step 2 keeps the exact date field and adds one-tap days and times, or the chosen
  professional's real free times when the patient came from a profile. Step 3 shows faces. A live
  "Your request" summary (service, when, where, professional, price) stays in view on desktop; on
  phones Back / Continue and the price stick to the bottom.
- Payment stays after confirmation (unchanged); the summary says so.

## Not in this phase
Live tracking (B4) and family access (B9) still need supervisor approval. Progress view (B5), mobile
feel (B6), brand set (B7) and admin console (B8) are later phases.
