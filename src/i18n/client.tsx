"use client";
import { createContext, useContext, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/navigation";
import { makeI18n, type I18n, type Messages } from "./translate";
import type { Language } from "./languages";
import { setLanguage } from "./actions";

const Context = createContext<I18n | null>(null);

/** Gives browser components this request's language; only that language's lines are sent. */
export function I18nProvider({
  lang,
  messages,
  english,
  children,
}: {
  lang: Language;
  messages: Messages;
  /** The English lines, needed only for Urdu (fallback and matching database text). */
  english?: Messages;
  children: React.ReactNode;
}) {
  const value = useMemo(
    () => makeI18n(lang, messages, english ?? messages),
    [lang, messages, english],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

const empty = makeI18n("en", {} as Messages, {} as Messages);
export function useI18n(): I18n {
  return useContext(Context) ?? empty;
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
/** A date and time in the current language and the service's time zone. */
export function When({
  value,
  timeZone,
  short = false,
}: {
  value: string | Date;
  timeZone?: string;
  short?: boolean;
}) {
  const i18n = useI18n();
  return short
    ? i18n.shortDate(value, timeZone)
    : i18n.dateTime(value, timeZone);
}
/** A stored status name (e.g. "Confirmed") in the current language. */
export function StatusText({ status }: { status: string }) {
  return useI18n().status(status);
}
/** Database-written English (notifications, errors) in the current language. */
export function DbText({ text }: { text: string | null | undefined }) {
  return useI18n().text(text);
}

/** Keeps the device's language in step with the account's (administrators: English). */
export function LanguageSync({ target }: { target: Language }) {
  const { lang } = useI18n();
  const router = useRouter();
  // One attempt per target: if the browser refuses the language cookie, syncing again would refresh forever.
  const tried = useRef<Language | null>(null);
  useEffect(() => {
    if (lang === target || tried.current === target) return;
    tried.current = target;
    setLanguage(target).then(() => router.refresh());
  }, [lang, target, router]);
  return null;
}
