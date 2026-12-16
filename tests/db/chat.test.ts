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
let hina: string;
let ayesha: string;
let bilal: string;
let admin: string;
const window = () => ({
  area: "Peshawar",
  availableFrom: hoursFromNow(-2),
  availableTo: hoursFromNow(24 * 60),
});

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    serviceId: service,
    ...window(),
  });
  hina = await verifiedProvider(db, {
    name: "Hina Malik",
    serviceId: service,
    ...window(),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function visit(start: Date, provider: string) {
  const r = await call(
    ayesha,
    "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
    [
      service,
      start.toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  return r.rows[0].id as string;
}
const send = (user: string, thread: string, body: string) =>
  call(user, "select public.send_message($1,$2) as id", [thread, body]);
async function read(user: string, thread: string) {
  const r = await call(user, "select * from public.chat_messages_for($1)", [
    thread,
  ]);
  return r.rows as { body: string; mine: boolean; sender_name: string }[];
}

describe("patient–professional chat", () => {
  it("participants can chat once the professional accepts", async () => {
    const id = await visit(karachiOn(1, 10), sara);
    await expect(send(ayesha, id, "Salaam")).rejects.toThrow(
      "Chat opens once the professional accepts",
    );
    await call(sara, "select public.accept_booking($1)", [id]);
    await send(ayesha, id, "Salaam, please bring a blood pressure cuff");
    const seen = await read(sara, id);
    expect(seen).toEqual([
      expect.objectContaining({
        body: "Salaam, please bring a blood pressure cuff",
        mine: false,
        sender_name: "Ayesha Khan",
      }),
    ]);
    await send(sara, id, "Of course, see you on Monday");
    expect((await read(ayesha, id)).map((m) => [m.body, m.mine])).toEqual([
      ["Salaam, please bring a blood pressure cuff", true],
      ["Of course, see you on Monday", false],
    ]);
  });

  it("other people cannot read or send", async () => {
    const id = await visit(karachiOn(2, 10), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    await send(ayesha, id, "Private note");
    await expect(send(bilal, id, "Hello")).rejects.toThrow("Not permitted");
    expect(await read(bilal, id)).toEqual([]);
    expect(await read(hina, id)).toEqual([]);
    expect(await read(admin, id)).toEqual([]);
    const direct = await call(
      ayesha,
      "select count(*)::int as n from public.chat_messages",
    ).catch((e: Error) => e);
    expect(direct).toBeInstanceOf(Error);
  });

  it("a course has one chat covering its visits", async () => {
    const r = await call(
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
    const course = r.rows[0].id as string;
    await call(sara, "select public.accept_course($1)", [course]);
    await send(ayesha, course, "Which days work for the exercises?");
    expect((await read(sara, course)).map((m) => m.body)).toEqual([
      "Which days work for the exercises?",
    ]);
    const v = await db.query<{ id: string }>(
      "select id from public.bookings where course_id=$1 limit 1",
      [course],
    );
    await expect(send(ayesha, v.rows[0].id, "Hi")).rejects.toThrow(
      "Chat is not available here",
    );
  });

  it("messages keep their order", async () => {
    const id = await visit(karachiOn(4, 10), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    for (const body of ["one", "two", "three"]) await send(ayesha, id, body);
    expect((await read(sara, id)).map((m) => m.body)).toEqual([
      "one",
      "two",
      "three",
    ]);
  });

  it("a replaced professional loses earlier messages while the patient keeps them", async () => {
    const zara = await verifiedProvider(db, {
      name: "Zara Noor",
      serviceId: service,
      ...window(),
    });
    const id = await visit(karachiOn(5, 10), zara);
    await call(zara, "select public.accept_booking($1)", [id]);
    await send(ayesha, id, "First message");
    await send(zara, id, "Reply from Zara");
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      zara,
      "Synthetic suspension",
    ]);
    await call(admin, "select public.assign_booking($1,$2,$3)", [
      id,
      hina,
      "Hina takes over",
    ]);
    await call(hina, "select public.accept_booking($1)", [id]);
    expect(await read(hina, id)).toEqual([]);
    await send(hina, id, "Hello from Hina");
    expect((await read(ayesha, id)).map((m) => m.body)).toEqual([
      "First message",
      "Reply from Zara",
      "Hello from Hina",
    ]);
    expect((await read(hina, id)).map((m) => m.body)).toEqual([
      "Hello from Hina",
    ]);
    expect(await read(zara, id)).toEqual([]);
  });

  it("the chat closes 7 days after its last visit", async () => {
    const id = await visit(karachiOn(6, 10), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    await send(ayesha, id, "Thank you");
    await db.query(
      "update public.bookings set status='Cancelled' where id=$1",
      [id],
    );
    await db.query(
      "update public.booking_history set created_at=now()-interval '8 days' where booking_id=$1",
      [id],
    );
    await expect(send(ayesha, id, "One more thing")).rejects.toThrow(
      "This chat is closed",
    );
    expect((await read(ayesha, id)).map((m) => m.body)).toEqual(["Thank you"]);
  });

  it("message length is limited", async () => {
    const id = await visit(karachiOn(7, 10), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    for (const body of ["   ", "x".repeat(2001)])
      await expect(send(ayesha, id, body)).rejects.toThrow(
        "Write a message of up to 2,000 characters",
      );
  });

  it("one notification per chat every 10 minutes", async () => {
    const id = await visit(karachiOn(1, 15), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    for (const body of ["a", "b", "c"]) await send(ayesha, id, body);
    const notes = await db.query<{ title: string; booking_id: string }>(
      "select title,booking_id from public.notifications where user_id=$1 and title like 'New message%' and booking_id=$2",
      [sara, id],
    );
    expect(notes.rows).toEqual([
      { title: "New message from Ayesha Khan", booking_id: id },
    ]);
  });

  it("emoji and accented text are stored unchanged", async () => {
    const id = await visit(karachiOn(2, 15), sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    await send(ayesha, id, "Café at 10? 🙏 — Ayesha");
    expect((await read(sara, id))[0].body).toBe("Café at 10? 🙏 — Ayesha");
  });
});
