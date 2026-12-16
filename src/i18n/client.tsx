"use client";
import { i18n } from "./dictionary";
import type { I18n } from "./translate";

export function useI18n(): I18n {
  return i18n;
}

/** Renders text by key in server components without passing the helper around. */
export function T({
  k,
  params,
}: {
  k: Parameters<I18n["t"]>[0];
  params?: Parameters<I18n["t"]>[1];
}) {
  return useI18n().t(k, params);
}
/** A date and time in the service's time zone. */
export function When({
  value,
  timeZone,
  short = false,
}: {
  value: string | Date;
  timeZone?: string;
  short?: boolean;
}) {
  const { shortDate, dateTime } = useI18n();
  return short ? shortDate(value, timeZone) : dateTime(value, timeZone);
}
/** A stored status name (e.g. "Confirmed"). */
export function StatusText({ status }: { status: string }) {
  return useI18n().status(status);
}
/** Database-written text (notifications, errors). */
export function DbText({ text }: { text: string | null | undefined }) {
  return useI18n().text(text);
}
