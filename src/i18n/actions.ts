"use server";
import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { configured, db } from "@/lib/database/server";
import { isLanguage, languageCookie, type Language } from "./languages";

/** Saves the language on this device and, when signed in, on the account. */
export async function setLanguage(lang: Language): Promise<void> {
  if (!isLanguage(lang)) return;
  (await cookies()).set(languageCookie, lang, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    httpOnly: true,
  });
  if (configured()) {
    try {
      const client = await db();
      const {
        data: { user },
      } = await client.auth.getUser();
      if (user) await client.rpc("set_language", { p_language: lang });
    } catch {
      // The device choice still applies; the account copy is refreshed on the next switch.
    }
  }
  revalidatePath("/", "layout");
}
