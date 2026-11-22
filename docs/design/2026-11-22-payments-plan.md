# Payments Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Pay for visits in the app (card, JazzCash, Easypaisa, Raast — demo until merchant accounts exist) or in cash recorded by the professional, with a ledger of earnings, payouts, refunds and a 0% launch commission.

**Architecture:** Migration `028_payments_ledger.sql` extends `payments`, adds `earnings`, `payouts`, `payout_accounts` and a single `private.record_payment` that turns a payment Paid and writes its earning (also used by the Safepay webhook); the app adds method adapters with a labelled demo checkout, the visit payment panel and cash button, Earnings and Payouts screens, and Urdu lines.

**Tech Stack:** PostgreSQL (PGlite in tests), Next.js 16, TypeScript, Vitest.

**Spec:** `docs/design/2026-11-22-payments.md`

## Global Constraints
- Branch `feat/payments` on top of `feat/urdu` (migrations 018 – 027).
- Methods: `Cash`, `Card`, `JazzCash`, `Easypaisa`, `Raast` (legacy `Local simulation`); environments `demo`, `sandbox`, `live`, `offline` (cash).
- Commission 0 – 50%, default 0, copied to each booking on insert.
- Held by: `professional` for cash, `careathome` for online. Owed to a professional per open entry: net when CareAtHome holds the money, minus the commission when the professional holds it.
- Receipt numbers `CAH-<year>-<6 digits>`, sequential per year.
- Errors: `Payment opens once the visit is confirmed`, `This visit is already paid`, `Record cash after the visit starts`, `The professional has not added a payout account`, `Nothing is owed to this professional`, `Check the payout account details`, `Choose a commission from 0 to 50%`, `Refund card payments in the Safepay dashboard`, `Reason is required`, `Not permitted`.

## Review Focus
1. Double payment: two approvals or cash after online payment never create a second Paid record (Task 1 test).
2. A demo checkout can never confirm a sandbox or live payment (Task 1 test).
3. A refund after payout is carried as a negative balance, not lost (Task 1 test).
4. Professionals see only their own earnings and payouts; patients see none (Task 1 test).
5. Changing the commission never changes existing bookings (Task 1 test).

---

### Task 1: Ledger, payments and payouts in the database
**Files:** Create `database/migrations/028_payments_ledger.sql`, `tests/db/payments.test.ts`.
- [ ] Failing tests → implement → `npx.cmd vitest run tests/db` PASS → commit `feat(db): payment ledger, cash, demo checkout, payouts and commission`.

### Task 2: App
**Files:** `src/modules/payments/methods.ts` (adapters), `src/app/dashboard/payments/demo/[id]/page.tsx`, payment actions, visit-page panel and cash button, `src/modules/care/screens/earnings.tsx`, `src/modules/care/screens/payouts.tsx`, registry/menu, settings commission field, receipt route, data client, Urdu and English lines, `tests/unit/payments-ledger.test.ts`, `tests/e2e/payments.spec.ts`, seed, docs.
- [ ] Implement → typecheck, lint, test, build → commit.
