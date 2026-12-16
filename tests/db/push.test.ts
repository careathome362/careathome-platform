import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createAccount, freshDatabase } from "./harness";

let db: PGlite;
let ali: string;
let sara: string;
const key = "B".repeat(87);
const secret = "a".repeat(22);
const subscribe = (user: string, endpoint: string) =>
  asUser(db, user, (tx) =>
    tx.query("select public.save_push_subscription($1,$2,$3)", [
      endpoint,
      key,
      secret,
    ]),
  );
const devices = async (user: string) =>
  (
    await asUser(db, user, (tx) =>
      tx.query<{ n: number }>("select public.push_devices() as n"),
    )
  ).rows[0].n;
async function notify(user: string, title: string) {
  await db.query(
    "insert into public.notifications(user_id,title,body,event_key) values($1,$2,'Open your workspace.',gen_random_uuid()::text)",
    [user, title],
  );
}
const claim = () =>
  db.transaction(async (tx) => {
    await tx.exec("set local role service_role");
    return (
      await tx.query<{ id: string; endpoint: string; title: string }>(
        "select * from public.claim_pushes()",
      )
    ).rows;
  });

beforeAll(async () => {
  db = await freshDatabase();
  ali = await createAccount(db, "patient", "Ali");
  sara = await createAccount(db, "provider", "Sara");
}, 120000);

describe("phone notifications (FR-076)", () => {
  it("queues each new notification once per device the person turned on, and only for them", async () => {
    await subscribe(ali, "https://push.example/ali-phone");
    await subscribe(ali, "https://push.example/ali-laptop");
    expect(await devices(ali)).toBe(2);
    expect(await devices(sara)).toBe(0);
    await notify(ali, "Visit update: Confirmed");
    await notify(sara, "New visit request");
    const batch = await claim();
    expect(batch.map((p) => p.endpoint).sort()).toEqual([
      "https://push.example/ali-laptop",
      "https://push.example/ali-phone",
    ]);
    expect(batch.every((p) => p.title === "Visit update: Confirmed")).toBe(
      true,
    );
    // Claimed rows are locked, so a second worker does not send them twice.
    expect(await claim()).toEqual([]);
    for (const p of batch)
      await db.query("select public.finish_push($1,true,false)", [p.id]);
  });

  it("forgets a device the push service reports as gone", async () => {
    await notify(ali, "Visit update: Cancelled");
    const batch = await claim();
    const gone = batch.find((p) => p.endpoint.endsWith("ali-laptop"))!;
    await db.query("select public.finish_push($1,false,true)", [gone.id]);
    expect(await devices(ali)).toBe(1);
  });

  it("moves a device to whoever signs in on it, and lets people remove only their own devices", async () => {
    await subscribe(sara, "https://push.example/ali-phone");
    expect(await devices(ali)).toBe(0);
    expect(await devices(sara)).toBe(1);
    await asUser(db, ali, (tx) =>
      tx.query("select public.remove_push_subscription($1)", [
        "https://push.example/ali-phone",
      ]),
    );
    expect(await devices(sara)).toBe(1);
  });

  it("refuses bad endpoints and keeps the queue functions away from signed-in users", async () => {
    await expect(subscribe(ali, "http://insecure.example/x")).rejects.toThrow();
    await expect(
      asUser(db, ali, (tx) => tx.query("select * from public.claim_pushes()")),
    ).rejects.toThrow(/permission denied/);
  });
});
