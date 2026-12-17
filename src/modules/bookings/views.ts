/** Simple visit tabs for the visits list: what is coming, what is done, what was cancelled. */
export type VisitView = "upcoming" | "past" | "cancelled";

export const VISIT_VIEWS: VisitView[] = ["upcoming", "past", "cancelled"];

export function visitView(status: string): VisitView {
  if (status === "Cancelled") return "cancelled";
  if (status === "Completed") return "past";
  return "upcoming";
}

export function parseVisitView(value?: string): VisitView | null {
  return VISIT_VIEWS.includes(value as VisitView) ? (value as VisitView) : null;
}

/** Group keys, in the order they show on screen. */
export type VisitGroup =
  "late" | "today" | "week" | "later" | "past" | "cancelled";

const ORDER: VisitGroup[] = [
  "late",
  "today",
  "week",
  "later",
  "past",
  "cancelled",
];

type Visit = { status: string; starts_at: string };

function dayKey(iso: number | string, timeZone: string) {
  return new Intl.DateTimeFormat("en-CA", { timeZone }).format(new Date(iso));
}

export function visitGroup(
  visit: Visit,
  timeZone: string,
  now = Date.now(),
): VisitGroup {
  const view = visitView(visit.status);
  if (view !== "upcoming") return view;
  const start = Date.parse(visit.starts_at);
  const today = dayKey(now, timeZone);
  const day = dayKey(start, timeZone);
  if (day === today) return "today";
  if (start < now) return "late";
  if (start - now < 7 * 24 * 60 * 60 * 1000) return "week";
  return "later";
}

/**
 * Splits visits into ordered groups. Coming visits run soonest first;
 * finished and cancelled ones run newest first.
 */
export function groupVisits<T extends Visit>(
  visits: T[],
  timeZone: string,
  now = Date.now(),
): { key: VisitGroup; visits: T[] }[] {
  const groups = new Map<VisitGroup, T[]>();
  for (const visit of visits) {
    const key = visitGroup(visit, timeZone, now);
    groups.set(key, [...(groups.get(key) ?? []), visit]);
  }
  return ORDER.filter((key) => groups.has(key)).map((key) => {
    const list = groups.get(key)!;
    const soonest =
      key === "late" || key === "today" || key === "week" || key === "later";
    list.sort((a, b) =>
      soonest
        ? Date.parse(a.starts_at) - Date.parse(b.starts_at)
        : Date.parse(b.starts_at) - Date.parse(a.starts_at),
    );
    return { key, visits: list };
  });
}

/** Administrator tabs: what needs a decision first, then by time. */
export type AdminTab = "action" | "today" | "upcoming" | "past" | "cancelled";

export const ADMIN_TABS: AdminTab[] = [
  "action",
  "today",
  "upcoming",
  "past",
  "cancelled",
];

export function parseAdminTab(value?: string): AdminTab | null {
  return ADMIN_TABS.includes(value as AdminTab) ? (value as AdminTab) : null;
}

type AdminVisit = Visit & { provider_id: string | null };

/** True when the care team has to act: review, assign or reassign. `overdue` is a request nobody answered in time. */
export function needsAdmin(visit: AdminVisit, overdue: boolean): boolean {
  return (
    visit.status === "Pending Assignment" ||
    visit.status === "Reassignment Required" ||
    (visit.status === "Requested" && !visit.provider_id) ||
    overdue
  );
}

export function inAdminTab(
  tab: AdminTab,
  visit: AdminVisit,
  overdue: boolean,
  timeZone: string,
  now = Date.now(),
): boolean {
  if (tab === "action") return needsAdmin(visit, overdue);
  if (tab === "past") return visit.status === "Completed";
  if (tab === "cancelled") return visit.status === "Cancelled";
  if (visitView(visit.status) !== "upcoming") return false;
  const today = visitGroup(visit, timeZone, now) === "today";
  return tab === "today" ? today : !today && Date.parse(visit.starts_at) > now;
}
