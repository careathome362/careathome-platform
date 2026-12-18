# Brand and features (Dec 18, migration 058)

Administrators open **Brand and features** in the workspace menu (`/dashboard/brand`). Every change is
saved in `public.settings` and shows on every page on the next load: the app reads the brand on each
request (cached 60 s, cleared on every save with `updateTag("brand")`), and the browser receives it
through `BrandSync` in the root layout.

## What the administrator can change

| Setting | Where it shows |
| --- | --- |
| Service name | Header, footer, workspace sidebar, page titles, installed-app name, loading screen, every wording line (the default name in `en.ts` is swapped at render), notification and security emails, push messages, receipts, PDF reports |
| Tagline | Footer, PDF header |
| Brand colour (7 tested themes) | Buttons, links, highlights, phone status bar, installed-app colour. Every theme passes WCAG AA in light and dark mode |
| Logo upload (PNG, JPEG, WebP or SVG, up to 2 MB) | Header, sidebar, loading screen, install card, favicon, app icons (`/api/brand/logo`). Re-encoded on the server to a clean 512 px PNG; SVG becomes pixels, so no script can run |
| Support email and phone | Site footer |
| Organisation name and address | Site footer copyright line |
| Site notice | One line at the top of every page; empty hides it |
| Features: open requests, repeat visits, messages, live tracking, family access, supplies, wellbeing check-in, reviews | Hidden in menus and screens; the database refuses new records (`Feature off: …`). Existing records stay; visits under way finish |
| New patient / professional sign-ups | Sign-up form and Join link; the database refuses the account too |

Booking rules, cancellation policy, commission, payment accounts and services keep their existing
pages (Settings, Payouts, Collections, Services); the Brand page links to them.

## Not changed by the name

- The authenticator (TOTP) issuer and passkey name stay "CareAtHome", so existing authenticator
  entries and passkeys keep working.
- Seeds, background jobs and migrations ignore the feature switches.

## Built-in mark

The default mark is "Home cross": a soft house with a care cross cut through it, in the brand
colour tile (`src/components/brand-mark.tsx`, `public/icons/*`).
