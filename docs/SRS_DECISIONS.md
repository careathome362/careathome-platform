# SRS v1.1: answers to the open issues and items for approval

Written December 15, 2026 for the supervisor's approval (SRS Section 17). It records what the delivered system
actually does for each open issue in SRS Section 16, and lists the features that go beyond the SRS. The owner
decided on December 15 to **keep** those features and ask for approval, not to remove them.

## Open issues (SRS Section 16)

| ID | Question | What the delivered system does | Needs |
|---|---|---|---|
| OI-01 | Target platform | Responsive web app, installable as a PWA on Android and iPhone. A Play Store test build (Trusted Web Activity) also exists. | Approval |
| OI-02 | Language, framework, database | TypeScript, Next.js (App Router) and React; PostgreSQL 18 on Neon; Better Auth; Neon object storage; hosted on Vercel. | Approval |
| OI-03 | Roles in the first release | Patient, provider and administrator. Doctor (reads only reports shared with them) and platform owner (totals only) are available but optional. | Decide whether doctor accounts are offered at launch |
| OI-04 | Provider acceptance or administrator assignment | Both. A patient can ask a named professional, who accepts or declines; the care team (administrator) can assign; or the patient posts an open request and chooses an offer. Every route rechecks eligibility and conflicts in the database. | Approval of the open-request route (see below) |
| OI-05 | Care packages | Built as "care courses": a set number of visits on chosen weekdays, with terms (FR-031, FR-041). | Approval |
| OI-06 | Payment mode | Simulated payments, labelled "Demonstration — no money moves". Safepay sandbox is coded but off. Cash at the visit is recorded by the professional. | Choice of provider before real payments |
| OI-07 | Which AI features | Recovery summary (off until an API key and consent), PDF report (on), rule-based assignment suggestions with reasons, which an administrator can override (FR-048, FR-049). | Consent wording if the AI summary is switched on |
| OI-08 | Deployment location and credential checks | Pakistan. Administrators check CNIC, police certificate and PNMC licence (nurses) or degree and AHPC registration (physiotherapists) by hand, using the public register link. No automated registry integration (SRS 2.7). | Name the reviewer role |
| OI-09 | Cancellation, rescheduling, refund, no-show | Patients cancel free until 6 hours before; later, 20% of an online payment goes to the professional. Professional late cancellations count as strikes (3 in 30 days pauses new requests for 7 days). Rescheduling is checked against availability. Refunds need a reason and are recorded. | Approval of the numbers |
| OI-10 | Languages and currencies | English and Urdu (right to left); prices in PKR. Administrator screens are English only. | Native-speaker review of the Urdu |
| OI-11 | University template | Not known to the development team. | Supervisor |
| OI-12 | Deadline and realistic scope | Every SRS requirement is built except SMS (a Could item). Acceptance criteria AC-01 to AC-14 still need the walkthrough. | Date for the acceptance walkthrough |

## Differences from the SRS, for approval

1. **Open requests with price offers.** A patient can post a visit at a price between 70% and 150% of the
   standard price. Nearby eligible professionals accept or counter-offer, and the visit is confirmed when the
   patient chooses an offer. There is no administrator step. FR-043 allows "a defined assignment process approved
   by the project team"; this needs that approval. The agreed price is kept as the price snapshot (BR-011).
   SRS Section 15 lists dynamic pricing as future work, so the supervisor should confirm that it can stay.
2. **"Resubmission Required" verification status.** Added between Pending and a final decision, so an
   administrator can ask for a better document without rejecting. All SRS transitions in Section 10.2 still work,
   including re-application after rejection and reinstatement after suspension (tested in
   `tests/db/srs-evidence.test.ts`).
3. **Extra payment statuses** for the card gateway: Initializing, Partially refunded and Needs review, as well as
   the SRS's Pending, Paid, Failed and Refunded. Payment status stays separate from booking status (BR-005).
4. **Features beyond the SRS:** visit chat, safety check-ins and SOS (alerts the care team and tells users to call
   Rescue 1122, so it is not emergency dispatch), concerns, Urdu, dark mode, passkeys and Google sign-in,
   professional earnings and payouts with a commission setting (0% at launch), gender preference, suggested
   professionals, reliability board, installable app and Android build.

## Approval

| Role | Name | Approved items | Date |
|---|---|---|---|
| Project team | | | |
| Project supervisor | | | |
