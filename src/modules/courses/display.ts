const names = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** ISO weekdays (1 = Monday … 7 = Sunday) as "Mon & Thu" or "Mon, Wed & Fri". */
export function weekdayLabel(days: number[]): string {
  const labels = [...new Set(days)]
    .filter((d) => d >= 1 && d <= 7)
    .sort((a, b) => a - b)
    .map((d) => names[d - 1]);
  if (labels.length <= 1) return labels.join("");
  return labels.slice(0, -1).join(", ") + " & " + labels[labels.length - 1];
}

export function progressPercent(completed: number, planned: number): number {
  return planned > 0 ? Math.round((completed / planned) * 100) : 0;
}

export function courseStatusTone(
  status: string,
): "success" | "amber" | "danger" | "neutral" {
  if (status === "Completed" || status === "In Progress") return "success";
  if (status === "Pending" || status === "Not Started") return "amber";
  if (status === "Cancelled") return "danger";
  return "neutral";
}

type GroupableRequest = {
  id: string;
  starts_at: string;
  course_id: string | null;
};

/** Single-visit requests stay separate; course visits are gathered per course, in date order. */
export function splitRequests<T extends GroupableRequest>(
  requests: T[],
): { singles: T[]; courses: { courseId: string; requests: T[] }[] } {
  const singles = requests.filter((r) => !r.course_id);
  const byCourse = new Map<string, T[]>();
  for (const r of requests)
    if (r.course_id)
      byCourse.set(r.course_id, [...(byCourse.get(r.course_id) ?? []), r]);
  const courses = [...byCourse.entries()].map(([courseId, list]) => ({
    courseId,
    requests: [...list].sort((a, b) => a.starts_at.localeCompare(b.starts_at)),
  }));
  return { singles, courses };
}
