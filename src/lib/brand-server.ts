import "server-only";
import { unstable_cache } from "next/cache";
import { applicationDatabaseConfig } from "@/lib/database/config";
import { createDataClient } from "@/lib/database/data-client";
import { createExecutor } from "@/lib/database/executor";
import { configured } from "@/lib/database/server";
import { currentBrand, parseBrand, setBrand, type Brand } from "@/lib/brand";

/** Cache tag cleared by every brand, feature or logo save, so the next page shows the change. */
export const brandTag = "brand";

function anonymousClient() {
  return createDataClient(
    createExecutor(applicationDatabaseConfig(process.env), null),
  );
}

const loadBrand = unstable_cache(
  async (): Promise<Brand> => {
    const { data, error } = await anonymousClient().rpc("brand", {});
    if (error) throw new Error("brand unavailable");
    return parseBrand(data);
  },
  ["brand-v1"],
  { tags: [brandTag], revalidate: 60 },
);

/** The saved brand, also set for this render. If the database can't be reached, the last known one stays. */
export async function getBrand(): Promise<Brand> {
  let value = currentBrand();
  if (configured()) {
    try {
      value = await loadBrand();
    } catch {
      // Keep the last brand this server saw (the defaults before the first read).
    }
  }
  setBrand(value);
  return value;
}

/** The uploaded logo as a PNG, or null for the built-in mark. */
export async function getLogo(): Promise<Buffer | null> {
  if (!configured()) return null;
  const { data, error } = await anonymousClient().rpc("brand_logo", {});
  if (error || typeof data !== "string" || !data) return null;
  return Buffer.from(data, "base64");
}
