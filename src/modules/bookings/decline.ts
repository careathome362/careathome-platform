export const declineReasons = [
  "Not available at this time",
  "Outside my area",
  "Service not suitable",
  "Other",
] as const;

/** Joins a decline reason and optional note; returns "" when the choice is unknown or Other has no note. */
export function declineReason(choice: string, note: string): string {
  const detail = note.trim();
  if (!(declineReasons as readonly string[]).includes(choice)) return "";
  if (choice === "Other" && !detail) return "";
  return detail ? `${choice}: ${detail}` : choice;
}
