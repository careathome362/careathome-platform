/** Pure helpers for patient-reported check-ins (migration 044). */

export type Checkin = { day: string; score: number; note: string };

/** Normalises database rows (dates may arrive as strings or Date objects). */
export function toCheckins(rows: unknown): Checkin[] {
  if (!Array.isArray(rows)) return [];
  return rows
    .map((r) => {
      const row = r as { day: string | Date; score: unknown; note: unknown };
      const day =
        typeof row.day === "string"
          ? row.day.slice(0, 10)
          : new Date(row.day).toISOString().slice(0, 10);
      return { day, score: Number(row.score), note: String(row.note ?? "") };
    })
    .filter(
      (c) => /^\d{4}-\d{2}-\d{2}$/.test(c.day) && c.score >= 1 && c.score <= 5,
    );
}

/** "YYYY-MM-DD" plus or minus whole days. */
export function shiftDay(day: string, days: number): string {
  const d = new Date(day + "T12:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The last `days` calendar days ending today, oldest first, with the score of each (null when missing). */
export function dailySeries(
  checkins: Checkin[],
  today: string,
  days = 14,
): { day: string; score: number | null }[] {
  const byDay = new Map(checkins.map((c) => [c.day, c.score]));
  return Array.from({ length: days }, (_, i) => {
    const day = shiftDay(today, i - days + 1);
    return { day, score: byDay.get(day) ?? null };
  });
}

/** Average score over the 7 days ending `end` (inclusive), with how many days had a check-in. */
export function weekAverage(
  checkins: Checkin[],
  end: string,
): { average: number | null; count: number } {
  const start = shiftDay(end, -6);
  const inWeek = checkins.filter((c) => c.day >= start && c.day <= end);
  if (!inWeek.length) return { average: null, count: 0 };
  const sum = inWeek.reduce((total, c) => total + c.score, 0);
  return {
    average: Math.round((sum / inWeek.length) * 10) / 10,
    count: inWeek.length,
  };
}

/** Percent change of this week's average against last week's; null when either week is empty. */
export function weekChange(checkins: Checkin[], today: string): number | null {
  const now = weekAverage(checkins, today).average;
  const before = weekAverage(checkins, shiftDay(today, -7)).average;
  if (now === null || before === null || before === 0) return null;
  return Math.round(((now - before) / before) * 100);
}
