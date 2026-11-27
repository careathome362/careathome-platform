# CareAtHome roadmap to a market-leading service in Pakistan

Status: working plan · 22 November 2026 · owner asked to build toward a premium, market-leading
product that serves real users. SRS v1.0 is the floor, not the ceiling.

Each item goes through: short design → owner approval of product choices → plan → tests first →
build → local checks → Neon development branch checks → release with owner go-ahead.

## Phase 0 — Finish the FYP and release what is built
| # | Item | Depends on | Notes |
|---|---|---|---|
| 0.1 | Test and release migrations 018 – 021 on a Neon development branch, then live | Owner creates the branch | Booking accept/decline, gap closure, care courses, admin limit |
| 0.2 | Patient–professional chat per visit or course (FR-034, FR-035, FR-038) | — | Also a premium basic |
| 0.3 | Complaints and reports on a visit or profile, admin actions, safety concerns (FR-041, FR-042, FR-049, NFR-010) | 0.2 (report a message) | |
| 0.4 | SRS v1.0 requirement-to-test map, user guides, NFR notes (performance, compatibility, retention), diagrams, deployment guide | 0.2, 0.3 | |
| 0.5 | Signed Android build on Google Play | Owner: signing key decision, Play account | |

## Phase 1 — Launch-ready in one city (Peshawar first)
| # | Item | External dependency |
|---|---|---|
| 1.1 | Gender preference: patients can ask for a female or male professional; professionals record gender | Built on branch `feat/gender-preference` (migration 024) |
| 1.2 | Official verification: PNMC / AHPC / provincial council registration numbers, CNIC and police character certificate documents, admin checklist with register links, expiry reminders | Built on branch `feat/official-verification` (migration 026); licensed KYC vendor later |
| 1.3 | Visit safety: GPS check-in and check-out near the visit address, emergency (SOS) button, patient emergency contacts, incident reports | Built on branch `feat/visit-safety` (migration 025); incident reports come from 0.3 |
| 1.4 | Urdu throughout (bilingual, right-to-left), Pashto later | Built on branch `feat/urdu` (migration 027); translator review pending |
| 1.5 | Real payments: cash on visit with receipts, Raast / JazzCash / Easypaisa / cards through the gateway adapter, refunds, professional payouts and commission ledger, tax invoices | Built on branch `feat/payments` (migration 028) with a labelled demo checkout; merchant accounts needed for real money; tax invoices once a commission is charged |
| 1.6 | WhatsApp and SMS notifications through an adapter with a development inbox (like email today), Urdu templates; a business email sender | WhatsApp Business API, SMS provider, domain |
| 1.7 | Operations: scheduled jobs (reminders, expiry sweep), monitoring and alerts, separate production database, backups and restore drill, error tracking | Hosting budget |
| 1.8 | Terms of service, cancellation and refund policy drafts for a lawyer's review | Lawyer |

## Phase 2 — Premium
| # | Item |
|---|---|
| 2.1 | Family accounts: relatives (including overseas) linked to a patient, read-only visit feed, paying for a parent's care |
| 2.2 | Care plans, medication list and administration records, vitals (blood pressure, sugar) with out-of-range alerts |
| 2.3 | Monthly elder-care packages with a care manager; 12- and 24-hour attendants as a new professional category |
| 2.4 | Physiotherapy exercise programmes with videos and progress tracking |
| 2.5 | One-app services: lab sample collection, equipment rental, medicine delivery (partners) |
| 2.6 | Professional side: earnings dashboard (FR-055), payouts, training academy, route-friendly scheduling |
| 2.7 | Admin analytics: demand by area, response times, cancellations, revenue |

## Phase 3 — Market leadership
AI risk alerts from visit notes and vitals (without medical claims), hospital discharge and insurer
integrations, more cities, a native iPhone app.

## Working order
0.2 chat → 0.3 complaints → 1.1 gender preference → 1.3 visit safety → 1.2 verification →
1.4 Urdu → 1.5 payments (adapters first) → 1.6 messaging adapters → 1.7 operations →
0.4 / 0.5 documents and Android → Phase 2. Phase 0.1 happens as soon as the owner's Neon branch
exists; owner-dependent items are designed as adapters with development modes so building never
waits on an account.
