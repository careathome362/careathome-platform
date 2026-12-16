import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  karachiOn,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let service: string;
let sara: string;
let ayesha: string;
let bilal: string;
let visit: string;
let course: string;

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function threadOf(user: string, id: string) {
  const r = await call(user, "select * from public.chat_threads()");
  return r.rows.find((row) => row.thread_id === id) as
    Record<string, unknown> | undefined;
}

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  const v = await call(
    ayesha,
    "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
    [
      service,
      karachiOn(1, 10).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
    ],
  );
  visit = v.rows[0].id as string;
  await call(sara, "select public.accept_booking($1)", [visit]);
  const c = await call(
    ayesha,
    "select public.request_course($1,$2,$3::integer[],$4,$5,$6,$7,$8) as id",
    [
      service,
      karachiOn(3, 10).toISOString(),
      [3],
      2,
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
    ],
  );
  course = c.rows[0].id as string;
  await call(sara, "select public.accept_course($1)", [course]);
  await call(ayesha, "select public.send_message($1,$2)", [visit, "Hello"]);
  await call(ayesha, "select public.send_message($1,$2)", [
    visit,
    "Are you coming at ten?",
  ]);
});

describe("chat list", () => {
  it("the professional sees unread messages from the patient", async () => {
    const row = await threadOf(sara, visit);
    expect(row).toMatchObject({
      kind: "visit",
      title: "Home nursing visit",
      counterpart: "Ayesha Khan",
      last_body: "Are you coming at ten?",
      unread: 2,
      read_only: false,
    });
    expect(await threadOf(sara, course)).toMatchObject({
      kind: "course",
      unread: 0,
    });
  });

  it("marking read clears the count", async () => {
    await call(sara, "select public.mark_chat_read($1)", [visit]);
    expect((await threadOf(sara, visit))?.unread).toBe(0);
  });

  it("the patient sees the professional's public name and their replies as unread", async () => {
    await call(sara, "select public.send_message($1,$2)", [
      visit,
      "Yes, at ten",
    ]);
    expect(await threadOf(ayesha, visit)).toMatchObject({
      counterpart: "Sara Ahmed",
      unread: 1,
      last_body: "Yes, at ten",
    });
  });

  it("strangers see no threads", async () => {
    const r = await call(bilal, "select * from public.chat_threads()");
    expect(r.rows).toEqual([]);
  });
});
