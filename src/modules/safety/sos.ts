/** Nationwide numbers shown after an SOS. */
export const emergencyNumbers = [
  { label: "Rescue 1122", tel: "1122" },
  { label: "Police 15", tel: "15" },
];

type VisitTimes = { status: string; starts_at: string; ends_at: string };

/** Matches the database: Confirmed, In Progress or Completed, from 1 hour before to 2 hours after. */
export function sosWindowOpen(visit: VisitTimes, now = Date.now()): boolean {
  return (
    ["Confirmed", "In Progress", "Completed"].includes(visit.status) &&
    now >= Date.parse(visit.starts_at) - 3600000 &&
    now <= Date.parse(visit.ends_at) + 2 * 3600000
  );
}

/** Minutes a confirmed visit is past its start without being started; null otherwise. */
export function lateStartMinutes(
  visit: VisitTimes,
  now = Date.now(),
): number | null {
  const late = Math.floor((now - Date.parse(visit.starts_at)) / 60000);
  return visit.status === "Confirmed" && late > 0 ? late : null;
}
