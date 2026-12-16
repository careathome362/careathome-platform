type PaymentLite = {
  status: string;
  created_at: string;
  refunded_at?: string | null;
};

/**
 * A visit's current payment, as private.current_payment in migration 035 decides: its unrefunded payment,
 * or a refund made after the visit was last confirmed. A refund from before a later confirmation (a
 * professional cancelled and someone else took the visit) is history, and the visit can be paid again.
 */
export function currentPayment<T extends PaymentLite>(
  payments: T[],
  acceptedAt: string | null | undefined,
): T | null {
  const confirmed = acceptedAt ? Date.parse(acceptedAt) : null;
  const current = payments.filter(
    (p) =>
      p.status !== "Refunded" ||
      confirmed === null ||
      !p.refunded_at ||
      Date.parse(p.refunded_at) >= confirmed,
  );
  const open = (p: T) => (p.status !== "Refunded" ? 1 : 0);
  return (
    current.sort(
      (a, b) =>
        open(b) - open(a) ||
        Date.parse(b.created_at) - Date.parse(a.created_at),
    )[0] ?? null
  );
}
