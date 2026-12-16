import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { freshDatabase } from "./harness";

let db: PGlite;
beforeAll(async () => {
  db = await freshDatabase();
});
afterAll(async () => db.close());

const hash = "a".repeat(64);
const otherNetwork = "b".repeat(64);
const issue = async (email: string, ip = hash) =>
  (
    await db.query<{ status: string }>(
      "select private.issue_email_challenge(gen_random_uuid(),null,$1,'login',$2,$2,$3) as status",
      [email, hash, ip],
    )
  ).rows[0].status;
const earlier = (prefix: string, count: number) =>
  db.query(
    `insert into private.email_challenges(id,actor,email,purpose,context_hash,code_hash,ip_hash,created_at)
     select gen_random_uuid(),null,$1||g||'@example.test','login',$2,$2,$2,now()-interval '5 minutes'
     from generate_series(1,$3::int) g`,
    [prefix, hash, count],
  );

describe("email code limits for one shared network (migration 040)", () => {
  it("lets a demo room on one Wi-Fi request 100 codes an hour, then refuses", async () => {
    await earlier("first", 30);
    expect(await issue("thirty-first@example.test")).toBe("created");
    await earlier("more", 69);
    expect(await issue("hundred-first@example.test")).toBe("limited");
    expect(await issue("elsewhere@example.test", otherNetwork)).toBe("created");
  });

  it("keeps the 60-second cooldown for one address", async () => {
    expect(await issue("cooldown@example.test", otherNetwork)).toBe("created");
    expect(await issue("cooldown@example.test", otherNetwork)).toBe("cooldown");
  });
});
