type RequestState = { status: string; provider_id: string | null; open_until: string | null };

/**
 * Where an open request stands: getting offers while its window is open, "no deal yet" after.
 * Null for anything that is not an open request (confirmed visits, private or care-team requests).
 */
export function requestPhase(b: RequestState, now = Date.now()): "offers" | "no-deal" | null {
  if (b.status !== "Requested" || b.provider_id || !b.open_until) return null;
  return Date.parse(b.open_until) > now ? "offers" : "no-deal";
}

export type CancellationPolicy = { freeHours: number; strikeHours: number; feePercent: number };
const defaults: CancellationPolicy = { freeHours: 6, strikeHours: 12, feePercent: 20 };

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
