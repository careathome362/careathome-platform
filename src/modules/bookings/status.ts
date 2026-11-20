/** On-screen booking status names (SRS v1.0 wording). Stored values are unchanged. */
export function bookingStatusLabel(status: string, hasProvider = true): string {
  if (status === "Requested") return hasProvider ? "Pending" : "Pending review";
  if (status === "Pending Assignment") return "Finding a professional";
  if (status === "Reassignment Required") return "Finding a new professional";
  return status;
}
