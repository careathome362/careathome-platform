import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createAccount, freshDatabase } from "./harness";

let db: PGlite;
let ayesha: string;
beforeAll(async () => {
  db = await freshDatabase();
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
});
afterAll(async () => db.close());

const addPasskey = (user: string, credential = "cred-" + crypto.randomUUID()) =>
  db.query<{ id: string }>(
    `insert into public.identity_passkeys("userId","publicKey","credentialID","counter","deviceType","backedUp")
     values($1,'pk',$2,0,'multiDevice',true) returning id`,
    [user, credential],
  );

describe("sign-in methods (migration 029)", () => {
  it("stores passkeys for the sign-in service only", async () => {
    expect((await addPasskey(ayesha)).rows[0].id).toMatch(/^[0-9a-f-]{36}$/);
    await db.transaction(async (tx) => {
      await tx.exec("set local role careathome_auth");
      const rows = await tx.query(
        `select "credentialID" from public.identity_passkeys where "userId"=$1`,
        [ayesha],
      );
      expect(rows.rows).toHaveLength(1);
    });
    for (const role of [
      "authenticated",
      "careathome_app",
      "anon",
      "service_role",
    ])
      await expect(
        db.transaction(async (tx) => {
          await tx.exec(`set local role ${role}`);
          await tx.query("select * from public.identity_passkeys");
        }),
        role,
      ).rejects.toThrow(/permission denied/);
  });
  it("keeps each credential unique", async () => {
    await addPasskey(ayesha, "same-credential");
    await expect(addPasskey(ayesha, "same-credential")).rejects.toThrow(
      /duplicate|unique/,
    );
  });
  it("adds a photo preference that starts off", async () => {
    const row = await db.query<{ photoHidden: boolean }>(
      `select "photoHidden" from public.identity_users where id=$1`,
      [ayesha],
    );
    expect(row.rows[0].photoHidden).toBe(false);
  });
});
