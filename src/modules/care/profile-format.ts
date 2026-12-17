/** Pure helpers for the public professional profile and the booking flow's time picker. */

export type ProfileService = {
  id: string;
  name: string;
  description: string;
  price_minor: number;
  currency: string;
  duration_minutes: number;
};

export type ProviderProfile = {
  id: string;
  public_name: string;
  profession: "nurse" | "physiotherapist";
  qualifications: string;
  experience_years: number;
  specialisation: string;
  areas: string[];
  bio: string;
  demo: boolean;
  rating: number | string | null;
  review_count: number | string;
  services: ProfileService[];
  gender: string | null;
  documents_checked: boolean;
  completed_visits: number | string;
  member_since: string | Date | null;
  stars: Record<"1" | "2" | "3" | "4" | "5", number> | null;
};

export type PublicReview = {
  id: string;
  rating: number;
  comment: string;
  reviewed_on: string | Date;
};

/** "Wound care, elderly care; diabetes" → ["Wound care", "Elderly care", "Diabetes"], without repeats. */
export function specialtyList(
  text: string | null | undefined,
  max = 8,
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of (text ?? "").split(/[,;/|\n•·]+/)) {
    const item = raw.trim().replace(/\s+/g, " ").replace(/\.$/, "");
    if (item.length < 2 || item.length > 60) continue;
    const key = item.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(item.charAt(0).toUpperCase() + item.slice(1));
    if (out.length >= max) break;
  }
  return out;
}

/** The wall-clock parts of an instant in a time zone. */
function parts(date: Date, timeZone: string) {
  const values = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(date)
      .map((p) => [p.type, p.value]),
  );
  return values as Record<"year" | "month" | "day" | "hour" | "minute", string>;
}

/** An instant as the value of a datetime-local input in the service's time zone ("2026-12-18T10:30"). */
export function localInputValue(iso: string | Date, timeZone: string): string {
  const p = parts(new Date(iso), timeZone);
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}

/** Groups free start times by calendar day in the service's time zone, keeping their order. */
export function groupByDay(
  times: string[],
  timeZone: string,
): { day: string; times: string[] }[] {
  const groups: { day: string; times: string[] }[] = [];
  for (const iso of times) {
    const day = localInputValue(iso, timeZone).slice(0, 10);
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.times.push(iso);
    else groups.push({ day, times: [iso] });
  }
  return groups;
}

/** The next `count` calendar days (as "YYYY-MM-DD") in a time zone, starting today. */
export function nextDays(
  count: number,
  timeZone: string,
  now = new Date(),
): string[] {
  const days: string[] = [];
  for (let i = 0; days.length < count && i < count + 2; i++) {
    const day = localInputValue(
      new Date(now.getTime() + i * 86400000),
      timeZone,
    ).slice(0, 10);
    if (!days.includes(day)) days.push(day);
  }
  return days;
}

/** Half-hour times of day from `from` to `to` hours, as "HH:MM". */
export function dayTimes(from = 7, to = 21, stepMinutes = 30): string[] {
  const out: string[] = [];
  for (let m = from * 60; m <= to * 60; m += stepMinutes)
    out.push(
      `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`,
    );
  return out;
}

/** Share of reviews with each star count, for the rating bars (0–100, rounded). */
export function starShares(
  stars: ProviderProfile["stars"],
): { stars: number; count: number; percent: number }[] {
  const counts = [5, 4, 3, 2, 1].map((n) => ({
    stars: n,
    count: Number(stars?.[String(n) as "1"] ?? 0),
  }));
  const total = counts.reduce((sum, c) => sum + c.count, 0);
  return counts.map((c) => ({
    ...c,
    percent: total ? Math.round((c.count / total) * 100) : 0,
  }));
}
