import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { chooseLanguage, languageCookie } from "./languages";
import { i18nFor } from "./dictionary";

/** The language for this request; pass the signed-in role so administrators always get English. */
export const getLanguage = cache(async (role?: string | null) => {
  const [store, request] = await Promise.all([cookies(), headers()]);
  return chooseLanguage({
    cookie: store.get(languageCookie)?.value,
    acceptLanguage: request.get("accept-language"),
    role,
  });
});

export const getI18n = cache(async (role?: string | null) =>
  i18nFor(await getLanguage(role)),
);
