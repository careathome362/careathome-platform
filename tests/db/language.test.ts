import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createAccount, freshDatabase } from "./harness";

let db: PGlite;
let ayesha: string;
let bilal: string;
const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const languageOf = async (id: string) =>
  (
    await db.query<{ language: string }>(
      "select language from public.profiles where id=$1",
      [id],
    )
  ).rows[0].language;

beforeAll(async () => {
  db = await freshDatabase();
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
});

describe("each person's language", () => {
  it("starts as English and changes only for the signed-in person", async () => {
    expect(await languageOf(ayesha)).toBe("en");
    await call(ayesha, "select public.set_language('ur')");
    expect(await languageOf(ayesha)).toBe("ur");
    expect(await languageOf(bilal)).toBe("en");
    const own = await call(
      ayesha,
      "select language from public.profiles where id=$1",
      [ayesha],
    );
    expect(own.rows[0]).toEqual({ language: "ur" });
  });
  it("accepts only English or Urdu, and only from signed-in people", async () => {
    await expect(
      call(ayesha, "select public.set_language('fr')"),
    ).rejects.toThrow("Choose English or Urdu");
    await expect(
      call(ayesha, "select public.set_language(null)"),
    ).rejects.toThrow("Choose English or Urdu");
    await expect(
      call(null, "select public.set_language('ur')"),
    ).rejects.toThrow();
  });
  it("the sign-in service can read a person's language and role for their security-code email", async () => {
    const rows = await db.transaction(async (tx) => {
      await tx.exec("set local role careathome_auth");
      return tx.query<{ language: string; role: string }>(
        "select language,role from public.profiles where id=$1",
        [ayesha],
      );
    });
    expect(rows.rows[0]).toEqual({ language: "ur", role: "patient" });
  });
});
