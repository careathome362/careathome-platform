# Calm precision redesign (17 December 2026)

## Why

After the premium phases 1 to 4 the main screens still looked almost the same as before: the phases added
pages and polish on top of the old sage-and-olive look. The client asked for a visibly new, premium design.
Two directions were mocked up ("Calm precision", light, and "Midnight clinic", dark). The client chose
**Calm precision**. Mockup: https://claude.ai/artifact/5Rn5nqYzY1eSDQoSX4peVY

## The look

| Token            | Value                  | Use                                         |
| ---------------- | ---------------------- | ------------------------------------------- |
| `--canvas`       | `#fafaf7` (warm white) | page ground                                 |
| `--ink`          | `#101614`              | text, strongest buttons, dark tiles         |
| `--brand`        | `#0b5d4b` (emerald)    | the one accent: main actions, next visit    |
| `--brand-soft`   | `#e7efea`              | quiet emerald surfaces                      |
| `--sand`         | `#efe9df`              | second surface (physiotherapy, prices)      |
| `--line`         | `#e8e6e0`              | hairline borders                            |
| `--font-display` | Inter Tight            | headings, tight tracking (-0.03 to -0.045em) |

Body text stays Inter. Cards are white with a hairline border and almost no shadow; radius 22 to 28 px.
The phone tab bar is a floating dark pill.

## What changed

- `src/styles/tokens.css`: new light palette, larger card radii, softer shadows, `--sand`, `--font-display`.
- `src/styles/calm.css` (loaded last): type, buttons, public header, the new home page, workspace sidebar and
  top bar, cards, the emerald next-visit card, patient quick actions, admin attention cards, phone tab bar.
- `src/app/page.tsx`: new public home (hero with a drawn phone showing sample details, a bento of reasons,
  the two services with live "from" prices, how it works, joining for professionals, closing call to action).
- `src/modules/home/patient-home.tsx`: quick actions (book, daily check-in, visits, payments); at most two
  care course cards with a link to all of them.
- Brand mark: a house in an emerald square.

No data, permission or database change. Dark mode keeps working through the same tokens.
