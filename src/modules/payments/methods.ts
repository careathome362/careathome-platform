/** Online payment methods. Each runs through the demo checkout until its merchant account is configured. */
export const onlineMethods = [
  "Card",
  "JazzCash",
  "Easypaisa",
  "Raast",
] as const;
export type OnlineMethod = (typeof onlineMethods)[number];
export const payoutMethods = [
  "Bank transfer",
  "JazzCash",
  "Easypaisa",
  "Raast",
] as const;

/**
 * The online methods the visit page offers through CareAtHome's demo checkout. When Safepay is switched
 * on (sandbox or live) cards use Safepay's own checkout panel instead, so Card is left out here.
 */
export function demoMethods(paymentMode: string): OnlineMethod[] {
  // Live payments: no demonstration checkout at all, so nothing is ever marked paid without money moving.
  if (paymentMode === "safepay_live") return [];
  return onlineMethods.filter(
    (m) => m !== "Card" || paymentMode === "simulation",
  );
}

type Entry = {
  held_by: string;
  net_minor: number;
  commission_minor: number;
  gross_minor: number;
  created_at: string | Date;
  payout_id: string | null;
  kind: string;
};

/** What CareAtHome owes the professional for one open entry: its net when CareAtHome holds the money, minus the commission when the professional does. */
export function owedFor(
  entry: Pick<Entry, "held_by" | "net_minor" | "commission_minor">,
): number {
  return entry.held_by === "careathome"
    ? entry.net_minor
    : 0 - entry.commission_minor;
}

/** Earnings (net of commission) this week, this month and in total, and what is waiting to be paid out. */
export function earningsTotals(entries: Entry[], now = Date.now()) {
  const day = 86400000;
  const startOfMonth = new Date(now);
  startOfMonth.setUTCDate(1);
  startOfMonth.setUTCHours(0, 0, 0, 0);
  let week = 0,
    month = 0,
    all = 0,
    open = 0;
  for (const e of entries) {
    const at = new Date(e.created_at).getTime();
    all += e.net_minor;
    if (at >= now - 7 * day) week += e.net_minor;
    if (at >= startOfMonth.getTime()) month += e.net_minor;
    if (!e.payout_id) open += owedFor(e);
  }
  return { week, month, all, open };
}
