/** Pure helpers for the administrator's charts: rolling seven-day buckets ending now. */

const DAY = 86400000;

/** Start times of the last `weeks` seven-day windows, oldest first (the last one ends now). */
export function weekStarts(now: number, weeks = 8): number[] {
  return Array.from({ length: weeks }, (_, i) => now - (weeks - i) * 7 * DAY);
}

/** How many timestamps fall in each seven-day window, oldest first. */
export function weeklyCounts(
  times: (string | null | undefined)[],
  now: number,
  weeks = 8,
): number[] {
  return weeklySums(
    times.map((t) => ({ at: t, value: 1 })),
    now,
    weeks,
  );
}

/** The sum of values in each seven-day window, oldest first. Items outside the windows are ignored. */
export function weeklySums(
  items: { at: string | null | undefined; value: number }[],
  now: number,
  weeks = 8,
): number[] {
  const out = Array.from({ length: weeks }, () => 0);
  const first = now - weeks * 7 * DAY;
  for (const item of items) {
    if (!item.at) continue;
    const t = Date.parse(item.at);
    if (Number.isNaN(t) || t < first || t >= now) continue;
    const index = Math.min(weeks - 1, Math.floor((t - first) / (7 * DAY)));
    out[index] += item.value;
  }
  return out;
}

/** Percent change from the previous value; null when there is nothing to compare with. */
export function percentChange(
  current: number,
  previous: number,
): number | null {
  if (!previous) return null;
  return Math.round(((current - previous) / previous) * 100);
}
