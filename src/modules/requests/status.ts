type RequestState = {
  status: string;
  provider_id: string | null;
  open_until: string | null;
};

/**
 * Where an open request stands: getting offers while its window is open, "no deal yet" after.
 * Null for anything that is not an open request (confirmed visits, private or care-team requests).
 */
export function requestPhase(
  b: RequestState,
  now = Date.now(),
): "offers" | "no-deal" | null {
  if (b.status !== "Requested" || b.provider_id || !b.open_until) return null;
  return Date.parse(b.open_until) > now ? "offers" : "no-deal";
}

/**
 * A private request its professional may still answer — accept, decline, or offer a price of their own,
 * which the patient can then choose (offers_for / choose_offer in migration 032).
 */
export function privateRequestOpen(
  b: {
    status: string;
    provider_id: string | null;
    accepted_at: string | null;
    respond_by: string | null;
  },
  now = Date.now(),
): boolean {
  return (
    b.status === "Requested" &&
    !!b.provider_id &&
    !b.accepted_at &&
    !!b.respond_by &&
    Date.parse(b.respond_by) > now
  );
}

export type CancellationPolicy = {
  freeHours: number;
  strikeHours: number;
  feePercent: number;
};
const defaults: CancellationPolicy = {
  freeHours: 6,
  strikeHours: 12,
  feePercent: 20,
};

/**
 * What a cancellation will mean, for the confirmation sheet (cancel_visit in migration 033 decides).
 * Patients: free until `freeHours` before, then late with the fee. Professionals: a strike under
 * `strikeHours` (an "unsafe location" reason never is; the sheet says so separately).
 */
export function cancellationOutcome(
  startsAt: string,
  role: "patient" | "provider",
  now = Date.now(),
  policy: CancellationPolicy = defaults,
): { late: boolean; strike: boolean; feePercent: number } {
  const hours = (Date.parse(startsAt) - now) / 3600000;
  if (role === "patient") {
    const late = hours < policy.freeHours;
    return { late, strike: false, feePercent: late ? policy.feePercent : 0 };
  }
  const strike = hours < policy.strikeHours;
  return { late: strike, strike, feePercent: 0 };
}
