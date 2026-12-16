import { describe, expect, it } from "vitest";
import {
  demoMethods,
  earningsTotals,
  changePercent,
  onlineMethods,
  owedFor,
  payoutMethods,
} from "../../src/modules/payments/methods";
import { receiptLines } from "../../src/modules/payments/receipt";
import { currentPayment } from "../../src/modules/payments/current";
import { en, type MessageKey } from "../../src/i18n/messages/en";

const now = Date.UTC(2026, 10, 23, 12);
const day = 86400000;
const entry = (
  over: Partial<Parameters<typeof owedFor>[0]> & Record<string, unknown>,
) => ({
  held_by: "careathome",
  gross_minor: 350000,
  commission_minor: 0,
  net_minor: 350000,
  created_at: new Date(now - day).toISOString(),
  payout_id: null,
  kind: "earning",
  ...over,
});

describe("what CareAtHome owes a professional", () => {
  it("owes the net of online payments and is owed the commission on cash", () => {
    expect(
      owedFor({
        held_by: "careathome",
        net_minor: 315000,
        commission_minor: 35000,
      }),
    ).toBe(315000);
    expect(
      owedFor({
        held_by: "professional",
        net_minor: 315000,
        commission_minor: 35000,
      }),
    ).toBe(-35000);
    expect(
      owedFor({
        held_by: "professional",
        net_minor: 350000,
        commission_minor: 0,
      }),
    ).toBe(0);
  });
  it("totals earnings by week, month and all time, and counts only open entries as waiting", () => {
    const totals = earningsTotals(
      [
        entry({}),
        entry({
          created_at: new Date(now - 10 * day).toISOString(),
          payout_id: "p1",
        }),
        entry({
          created_at: new Date(Date.UTC(2026, 9, 30)).toISOString(),
          held_by: "professional",
          payout_id: null,
        }),
        entry({ kind: "reversal", gross_minor: -350000, net_minor: -350000 }),
      ],
      now,
    );
    expect(totals).toEqual({
      week: 0,
      lastWeek: 350000,
      month: 350000,
      lastMonth: 350000,
      all: 700000,
      open: 0,
      weeks: [0, 0, 0, 0, 350000, 0, 350000, 0],
    });
  });
  it("compares a period with the one before, and says nothing when there was nothing before", () => {
    expect(changePercent(150, 100)).toBe(50);
    expect(changePercent(50, 100)).toBe(-50);
    expect(changePercent(100, 0)).toBeNull();
  });
  it("counts a late cancellation fee as earnings after the refund", () => {
    const totals = earningsTotals(
      [
        entry({}),
        entry({ kind: "reversal", gross_minor: -350000, net_minor: -350000 }),
        entry({
          kind: "cancellation_fee",
          gross_minor: 70000,
          net_minor: 70000,
        }),
      ],
      now,
    );
    expect(totals).toMatchObject({ week: 70000, all: 70000, open: 70000 });
  });
  it("carries a refund after payout as money owed back", () => {
    const totals = earningsTotals(
      [entry({ kind: "reversal", net_minor: -350000, gross_minor: -350000 })],
      now,
    );
    expect(totals.open).toBe(-350000);
  });
});

describe("payment methods", () => {
  it("offers every online method through the demo checkout, and cards through Safepay when it is on", () => {
    expect(demoMethods("simulation")).toEqual([...onlineMethods]);
    expect(demoMethods("safepay_sandbox")).toEqual([
      "JazzCash",
      "Easypaisa",
      "Raast",
    ]);
    // Live payments never offer the demonstration checkout.
    expect(demoMethods("safepay_live")).toEqual([]);
  });
  it("names every method and payout method", () => {
    for (const m of [
      ...onlineMethods,
      ...payoutMethods,
      "Cash",
      "Local simulation",
    ]) {
      expect(en[("method:" + m) as MessageKey], m).toBeTruthy();
    }
  });
});

describe("receipts", () => {
  const base = {
    receipt: "CAH-2026-000123",
    paidAt: "23 Nov 2026, 5:00 PM",
    service: "Home nursing visit",
    professional: "Sara Ahmed",
    method: "JazzCash",
    environment: "demo",
    amount: "Rs 3,500",
    commissionPercent: 0,
    commission: "Rs 0",
    status: "Paid",
    refundedAt: null,
  };
  it("shows the receipt number, method and no commission during the launch period", () => {
    const lines = Object.fromEntries(receiptLines(base));
    expect(lines.Receipt).toBe("CAH-2026-000123");
    expect(lines.Method).toBe("JazzCash");
    expect(lines.Commission).toBe("none");
    expect(lines.Refunded).toBeUndefined();
  });
  it("shows a commission once one is charged, cash paid to the professional, and refunds", () => {
    const lines = Object.fromEntries(
      receiptLines({
        ...base,
        method: "Cash",
        environment: "offline",
        commissionPercent: 10,
        commission: "Rs 350",
        status: "Refunded",
        refundedAt: "24 Nov 2026",
      }),
    );
    expect(lines.Method).toBe("Cash (paid to the professional)");
    expect(lines.Commission).toBe("10% (Rs 350)");
    expect(lines.Refunded).toBe("24 Nov 2026");
  });
});

describe("the current payment of a visit (migration 035)", () => {
  const at = (h: number) => new Date(Date.UTC(2026, 10, 28, h)).toISOString();
  const refunded = {
    id: "old",
    status: "Refunded",
    created_at: at(1),
    refunded_at: at(2),
  };
  it("is the unrefunded payment when a re-opened visit was paid again", () => {
    const paid = {
      id: "new",
      status: "Paid",
      created_at: at(4),
      refunded_at: null,
    };
    expect(currentPayment([refunded, paid], at(3))?.id).toBe("new");
  });
  it("is nothing when the refund was before the visit was confirmed again, so it can be paid", () => {
    expect(currentPayment([refunded], at(3))).toBeNull();
  });
  it("is the refund when it came after the visit was confirmed, or the visit is not confirmed yet", () => {
    expect(currentPayment([refunded], at(0))?.id).toBe("old");
    expect(currentPayment([refunded], null)?.id).toBe("old");
    expect(currentPayment([], at(0))).toBeNull();
  });
});
