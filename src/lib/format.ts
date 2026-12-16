import { intlLocale, type Language } from "../i18n/languages";
export function dateTime(
  value: string,
  timezone = "Asia/Karachi",
  lang: Language = "en",
) {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    timeZone: timezone,
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}
export function shortDate(
  value: string,
  timezone = "Asia/Karachi",
  lang: Language = "en",
) {
  return new Intl.DateTimeFormat(intlLocale(lang), {
    timeZone: timezone,
    day: "numeric",
    month: "short",
  }).format(new Date(value));
}
export function initials(name: string) {
  return (
    name
      .split(/\s+/)
      // Only words that start with a letter (skips separators such as "·").
      .filter((word) => /^\p{L}/u.test(word))
      .slice(0, 2)
      .map((n) => n[0])
      .join("")
      .toUpperCase()
  );
}
export function localInput(value: string, timezone = "Asia/Karachi") {
  const parts = new Intl.DateTimeFormat("sv-SE", {
    timeZone: timezone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(new Date(value));
  return parts.replace(" ", "T");
}
