/** Languages CareAtHome speaks. English is the source; Pashto can be added here later. */
export type Language = "en" | "ur";
export const languages: Language[] = ["en", "ur"];
export const languageCookie = "cah_lang";
/** Each language's name in its own script, for the switch. */
export const languageNames: Record<Language, string> = {
  en: "English",
  ur: "اردو",
};

export function isLanguage(value: unknown): value is Language {
  return value === "en" || value === "ur";
}
export function direction(lang: Language): "ltr" | "rtl" {
  return lang === "ur" ? "rtl" : "ltr";
}
export function intlLocale(lang: Language): "en-GB" | "ur-PK" {
  return lang === "ur" ? "ur-PK" : "en-GB";
}

/** The browser's most preferred language tag, by q-value then order. */
function preferred(acceptLanguage: string | null | undefined): string | null {
  const tags = (acceptLanguage ?? "")
    .split(",")
    .map((part, index) => {
      const [tag, ...rest] = part.trim().split(";");
      const q = Number(
        rest.find((r) => r.trim().startsWith("q="))?.split("=")[1] ?? 1,
      );
      return {
        tag: tag.trim().toLowerCase(),
        q: Number.isFinite(q) ? q : 0,
        index,
      };
    })
    .filter((t) => t.tag && t.q > 0)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  return tags[0]?.tag ?? null;
}

/**
 * The language to render. Administrators always get English. Otherwise the device's saved choice
 * (synced with the account at sign-in), then Urdu if the browser lists Urdu first, else English.
 */
export function chooseLanguage(input: {
  cookie?: string | null;
  acceptLanguage?: string | null;
  role?: string | null;
}): Language {
  if (input.role === "admin") return "en";
  if (isLanguage(input.cookie)) return input.cookie;
  return preferred(input.acceptLanguage)?.startsWith("ur") ? "ur" : "en";
}
