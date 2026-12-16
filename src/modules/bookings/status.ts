import { requestPhase } from "../requests/status";

/** On-screen booking status names (SRS v1.0 wording). Stored values are unchanged. */
export function bookingStatusLabel(status: string, hasProvider = true): string {
  if (status === "Requested") return hasProvider ? "Pending" : "Pending review";
  if (status === "Pending Assignment") return "Finding a professional";
  if (status === "Reassignment Required") return "Finding a new professional";
  return status;
}

type RequestState = {
  status: string;
  provider_id: string | null;
  accepted_at: string | null;
  respond_by: string | null;
  open_until?: string | null;
};

/** A professional's request that passed its respond-by time without an answer. */
export function isOverdueRequest(
  booking: RequestState,
  now = Date.now(),
): boolean {
  return (
    booking.status === "Requested" &&
    !booking.accepted_at &&
    !!booking.respond_by &&
    Date.parse(booking.respond_by) < now
  );
}

/** The badge text for a booking, including the derived "No reply" and open-request states. */
export function bookingDisplayLabel(
  booking: RequestState,
  now = Date.now(),
): string {
  const phase = requestPhase(
    { ...booking, open_until: booking.open_until ?? null },
    now,
  );
  if (phase) return phase === "offers" ? "Getting offers" : "No deal yet";
  return isOverdueRequest(booking, now)
    ? "No reply"
    : bookingStatusLabel(booking.status, !!booking.provider_id);
}

/** True when a visit has not started yet. */
export function startsInFuture(iso: string, now = Date.now()): boolean {
  return Date.parse(iso) > now;
}
