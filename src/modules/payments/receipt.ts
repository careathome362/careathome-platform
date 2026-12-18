type ReceiptInput = {
  receipt: string;
  paidAt: string;
  service: string;
  professional: string;
  method: string;
  environment: string;
  amount: string;
  commissionPercent: number;
  commission: string;
  status: string;
  refundedAt: string | null;
  /** Supplies used, paid with the visit (migration 056): no commission is taken on them. */
  supplies?: { visit: string; items: string[]; total: string } | null;
};

const methodNames: Record<string, string> = {
  "Local simulation": "Simulation",
};

/** The labelled lines of a visit receipt, in order. */
export function receiptLines(r: ReceiptInput): [string, string][] {
  const lines: [string, string][] = [
    ["Receipt", r.receipt],
    ["Date paid", r.paidAt],
    ["Service", r.service],
    ["Professional", r.professional],
    [
      "Method",
      (methodNames[r.method] ?? r.method) +
        (r.environment === "offline" ? " (paid to the professional)" : ""),
    ],
    ...(r.supplies
      ? ([
          ["Visit", r.supplies.visit],
          ...r.supplies.items.map((item) => ["Supply", item]),
          ["Supplies total", r.supplies.total + " (no commission)"],
        ] as [string, string][])
      : []),
    ["Amount", r.amount],
    [
      "Commission",
      r.commissionPercent > 0
        ? `${r.commissionPercent}% (${r.commission})` +
          (r.supplies ? " of the visit price" : "")
        : "none",
    ],
    ["Status", r.status],
  ];
  if (r.refundedAt) lines.push(["Refunded", r.refundedAt]);
  return lines;
}
