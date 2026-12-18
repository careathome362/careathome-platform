import { createElement, Fragment, type ReactNode } from "react";
import type { MessageKey } from "./messages/en";
import { branded } from "../lib/brand";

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

export type I18n = ReturnType<typeof makeI18n>;

/** The app's wording helpers: lines by key, stored status names and dates. */
export function makeI18n(messages: Messages) {
  // The administrator's service name replaces the default one in every line.
  const t = (key: MessageKey, params?: Params) =>
    fill(branded(messages[key] ?? key), params);
  /** A line with page elements (links, bold words) in its {placeholders}. */
  const rich = (
    key: MessageKey,
    parts: Record<string, ReactNode>,
  ): ReactNode[] =>
    branded(messages[key] ?? key)
      .split(/(\{\w+\})/)
      .map((segment, i) => {
        const m = /^\{(\w+)\}$/.exec(segment);
        return m && m[1] in parts
          ? createElement(Fragment, { key: i }, parts[m[1]])
          : segment;
      });
  const has = (key: string): key is MessageKey => Object.hasOwn(messages, key);
  /** A stored status or label (e.g. "Confirmed") as shown; unknown ones unchanged. */
  const status = (value: string) =>
    has("status:" + value) ? t(("status:" + value) as MessageKey) : value;
  /** Database-written text (notifications, errors), shown as stored. */
  const text = (value: string | null | undefined): string =>
    branded(value ?? "");
  const locale = "en-GB";
  return {
    locale,
    t,
    rich,
    status,
    text,
    /** "22 Nov 2026, 10:00" in the service's time zone. */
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
