import { createElement, Fragment, type ReactNode } from "react";
import { direction, intlLocale, type Language } from "./languages";
import type { MessageKey } from "./messages/en";

export type Params = Record<string, string | number | null | undefined>;
export type Messages = Record<MessageKey, string>;

/** Fills `{name}` placeholders; a placeholder without a value is left as written. */
export function fill(template: string, params?: Params): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => {
    const value = params[name];
    return value === undefined || value === null ? whole : String(value);
  });
}

/** The placeholder names in a line, sorted, for comparing translations. */
export function placeholders(template: string): string[] {
  return [
    ...new Set([...template.matchAll(/\{(\w+)\}/g)].map((m) => m[1])),
  ].sort();
}

const days: Record<string, string> = {
  Mon: "پیر",
  Tue: "منگل",
  Wed: "بدھ",
  Thu: "جمعرات",
  Fri: "جمعہ",
  Sat: "ہفتہ",
  Sun: "اتوار",
};
const months: Record<string, string> = {
  Jan: "جنوری",
  Feb: "فروری",
  Mar: "مارچ",
  Apr: "اپریل",
  May: "مئی",
  Jun: "جون",
  Jul: "جولائی",
  Aug: "اگست",
  Sep: "ستمبر",
  Oct: "اکتوبر",
  Nov: "نومبر",
  Dec: "دسمبر",
};
/** Day and month abbreviations in database-written dates ("Sun 22 Nov, 10:00 AM") in Urdu. */
export function urduDateWords(text: string): string {
  return text
    .replace(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/g, (d) => days[d])
    .replace(
      /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\b/g,
      (m) => months[m],
    )
    .replace(/, /g, "، ");
}

type Pattern = { key: MessageKey; regex: RegExp; names: string[] };
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** Every `db.*` line's English wording, compiled once into an anchored pattern. */
function compile(english: Messages): Pattern[] {
  return (
    (Object.keys(english) as MessageKey[])
      .filter((key) => key.startsWith("db."))
      .map((key) => {
        const names: string[] = [];
        const source = english[key]
          .split(/(\{\w+\})/)
          .map((part) => {
            const m = /^\{(\w+)\}$/.exec(part);
            if (!m) return escape(part);
            names.push(m[1]);
            return "(.+?)";
          })
          .join("");
        return { key, regex: new RegExp("^" + source + "$", "s"), names };
      })
      // Longer, more specific wordings first ("…for your care course" before "…a professional").
      .sort((a, b) => b.regex.source.length - a.regex.source.length)
  );
}

export type I18n = ReturnType<typeof makeI18n>;

/** Everything a screen needs to speak one language. */
export function makeI18n(
  lang: Language,
  messages: Messages,
  english: Messages,
) {
  const t = (key: MessageKey, params?: Params) =>
    fill(messages[key] ?? english[key] ?? key, params);
  /** A line with page elements (links, bold words) in its {placeholders}, so word order can differ. */
  const rich = (
    key: MessageKey,
    parts: Record<string, ReactNode>,
  ): ReactNode[] =>
    (messages[key] ?? english[key] ?? key)
      .split(/(\{\w+\})/)
      .map((segment, i) => {
        const m = /^\{(\w+)\}$/.exec(segment);
        return m && m[1] in parts
          ? createElement(Fragment, { key: i }, parts[m[1]])
          : segment;
      });
  const has = (key: string): key is MessageKey => Object.hasOwn(messages, key);
  /** A status or label stored in English (e.g. "Confirmed") in this language; unknown ones unchanged. */
  const status = (value: string) =>
    has("status:" + value) ? t(("status:" + value) as MessageKey) : value;
  const patterns = lang === "en" ? [] : compile(english);
  /** Database-written English (notifications, errors, action messages) in this language. */
  const text = (value: string | null | undefined): string => {
    if (!value) return "";
    if (lang === "en") return value;
    for (const p of patterns) {
      const m = p.regex.exec(value);
      if (!m) continue;
      const params: Params = {};
      p.names.forEach((name, i) => {
        const raw = m[i + 1];
        params[name] =
          name === "status"
            ? status(raw)
            : name === "item"
              ? has("kind:" + raw)
                ? t(("kind:" + raw) as MessageKey)
                : raw
              : name === "date"
                ? urduDateWords(raw)
                : name === "name" && has("who:" + raw)
                  ? t(("who:" + raw) as MessageKey)
                  : raw;
      });
      return t(p.key, params);
    }
    return value;
  };
  const locale = intlLocale(lang);
  return {
    lang,
    dir: direction(lang),
    locale,
    t,
    rich,
    status,
    text,
    /** "22 Nov 2026, 10:00" / "22 نومبر، 2026، 10:00 AM" in the service's time zone. */
    dateTime: (value: string | Date, timeZone = "Asia/Karachi") =>
      new Intl.DateTimeFormat(locale, {
        timeZone,
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(value)),
    shortDate: (value: string | Date, timeZone = "Asia/Karachi") =>
      new Intl.DateTimeFormat(locale, {
        timeZone,
        day: "numeric",
        month: "short",
      }).format(new Date(value)),
  };
}
