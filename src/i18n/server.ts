import "server-only";
import { i18n } from "./dictionary";
import { getBrand } from "@/lib/brand-server";

/** The wording helpers for server components, with the saved service name in place. */
export async function getI18n() {
  await getBrand();
  return i18n;
}
