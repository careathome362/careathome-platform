import { en } from "./messages/en";
import { ur } from "./messages/ur";
import { makeI18n, type Messages } from "./translate";
import type { Language } from "./languages";

export const dictionaries: Record<Language, Messages> = { en, ur };

/** The full helper set for one language (server code and tests). */
export function i18nFor(lang: Language) {
  return makeI18n(lang, dictionaries[lang], en);
}
