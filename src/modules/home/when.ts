/** How a visit time reads at a glance: "Happening now", "In 20 min", "Today, 7:00 PM", "Tomorrow, 1:00 PM". */
export type WhenKey =
  | "when.now"
  | "when.inMinutes"
  | "when.today"
  | "when.tomorrow"
  | "when.onDate";
export type When = { key: WhenKey; params: Record<string, string | number> };

function dayNumber(value: number, timeZone: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .formatToParts(new Date(value))
      .map((p) => [p.type, p.value]),
  );
  return (
    Date.UTC(Number(parts.year), Number(parts.month) - 1, Number(parts.day)) /
    86400000
  );
}

export function whenLabel(
  startsAt: string | Date,
  endsAt: string | Date,
  now: number,
  timeZone: string,
  locale: string,
): When {
  const start = new Date(startsAt).getTime();
  const end = new Date(endsAt).getTime();
  const time = new Intl.DateTimeFormat(locale, {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  }).format(start);
  if (now >= start && now < end) return { key: "when.now", params: { time } };
  const minutes = Math.ceil((start - now) / 60000);
  if (minutes > 0 && minutes <= 90)
    return { key: "when.inMinutes", params: { minutes, time } };
  const days = dayNumber(start, timeZone) - dayNumber(now, timeZone);
  if (days === 0) return { key: "when.today", params: { time } };
  if (days === 1) return { key: "when.tomorrow", params: { time } };
  const date = new Intl.DateTimeFormat(locale, {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
  }).format(start);
  return { key: "when.onDate", params: { date, time } };
}

/** A maps search for the visit address, opened in the phone's maps app. */
export function directionsUrl(address: string, area: string) {
  return (
    "https://www.google.com/maps/search/?api=1&query=" +
    encodeURIComponent(`${address}, ${area}, Pakistan`)
  );
}

/** The request time for server-rendered screens (each request renders fresh). */
export function requestTime() {
  return Date.now();
}
