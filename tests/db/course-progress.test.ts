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

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function course(
  first: Date,
  weekdays: number[],
  visits: number,
  provider = sara,
) {
  const result = await call(
    ayesha,
    "select public.request_course($1,$2,$3::integer[],$4,$5,$6,$7,$8) as id",
    [
      service,
      first.toISOString(),
      weekdays,
      visits,
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  return result.rows[0].id as string;
}
async function visitIds(id: string) {
  const result = await db.query<{ id: string }>(
    "select id from public.bookings where course_id=$1 order by starts_at",
    [id],
  );
  return result.rows.map((r) => r.id);
}
async function overview(user: string, id: string) {
  const result = await call(user, "select * from public.course_overview($1)", [
    id,
  ]);
  return result.rows[0] as Record<string, unknown> | undefined;
}
/** Move a confirmed visit to "now", then start and complete it as its professional. */
async function complete(provider: string, visit: string) {
  await db.query(
    "update public.bookings set starts_at=now()+interval '5 minutes',ends_at=now()+interval '65 minutes',busy_until=now()+interval '95 minutes' where id=$1",
    [visit],
  );
  await call(provider, "select public.start_visit($1)", [visit]);
  await call(provider, "select public.complete_visit($1,$2,$3,$4)", [
    visit,
    "Synthetic observation for a course visit.",
    "Synthetic patient report.",
    "Synthetic notes.",
  ]);
}
const counts = (row: Record<string, unknown> | undefined) =>
  row && {
    planned: row.planned,
    completed: row.completed,
    remaining: row.remaining,
    cancelled: row.cancelled,
    status: row.status,
  };

describe("care course progress (FR-030, FR-032, FR-033)", () => {
  it("status moves Pending → Not Started → In Progress → Completed", async () => {
    const id = await course(karachiOn(1, 10), [1], 3);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 3,
      completed: 0,
      remaining: 3,
      cancelled: 0,
      status: "Pending",
    });
    await call(sara, "select public.accept_course($1)", [id]);
    expect((await overview(ayesha, id))?.status).toBe("Not Started");
    const [one, two, three] = await visitIds(id);
    await complete(sara, one);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 3,
      completed: 1,
      remaining: 2,
      cancelled: 0,
      status: "In Progress",
    });
    await complete(sara, two);
    await complete(sara, three);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 3,
      completed: 3,
      remaining: 0,
      cancelled: 0,
      status: "Completed",
    });
  });

  it("cancelled visits leave the plan and completion follows the rest", async () => {
    const id = await course(karachiOn(2, 10), [2], 3);
    await call(sara, "select public.accept_course($1)", [id]);
    const [one, two, three] = await visitIds(id);
    await call(ayesha, "select public.cancel_booking($1,$2)", [
      three,
      "Away that week",
    ]);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 2,
      completed: 0,
      remaining: 2,
      cancelled: 1,
      status: "Not Started",
    });
    await complete(sara, one);
    await complete(sara, two);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 2,
      completed: 2,
      remaining: 0,
      cancelled: 1,
      status: "Completed",
    });
  });

  it("all visits cancelled is Cancelled", async () => {
    const id = await course(karachiOn(3, 10), [3], 2);
    await call(ayesha, "select public.cancel_course($1,$2)", [
      id,
      "Changed plans",
    ]);
    expect(counts(await overview(ayesha, id))).toEqual({
      planned: 0,
      completed: 0,
      remaining: 0,
      cancelled: 2,
      status: "Cancelled",
    });
  });

  it("completed never exceeds planned", async () => {
    const id = await course(karachiOn(4, 10), [4], 2);
    await call(sara, "select public.accept_course($1)", [id]);
    const [one, two] = await visitIds(id);
    await call(ayesha, "select public.cancel_booking($1,$2)", [
      two,
      "Not needed",
    ]);
    await complete(sara, one);
    await expect(
      call(sara, "select public.start_visit($1)", [two]),
    ).rejects.toThrow();
    const row = await overview(ayesha, id);
    expect(row?.completed).toBe(1);
    expect(row?.planned).toBe(1);
    const all = await call(
      admin,
      "select planned,completed from public.course_overview()",
    );
    expect(
      all.rows.every((r) => (r.completed as number) <= (r.planned as number)),
    ).toBe(true);
  });

  it("in-progress course with a released visit shows needs_new_professional", async () => {
    const zara = await verifiedProvider(db, {
      name: "Zara Noor",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-2),
      availableTo: hoursFromNow(24 * 60),
    });
    const id = await course(karachiOn(5, 10), [5], 3, zara);
    await call(zara, "select public.accept_course($1)", [id]);
    const [one] = await visitIds(id);
    await complete(zara, one);
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      zara,
      "Synthetic suspension",
    ]);
    const row = await overview(ayesha, id);
    expect(row?.status).toBe("In Progress");
    expect(row?.needs_new_professional).toBe(2);
  });

  it("patients see their courses, accepted professionals see theirs, others see none", async () => {
    const id = await course(karachiOn(6, 10), [6], 2);
    expect(await overview(sara, id)).toBeUndefined();
    await call(sara, "select public.accept_course($1)", [id]);
    expect(await overview(ayesha, id)).toBeDefined();
    expect(await overview(sara, id)).toBeDefined();
    expect(await overview(admin, id)).toBeDefined();
    expect(await overview(bilal, id)).toBeUndefined();
    expect(await overview(hina, id)).toBeUndefined();
    const direct = await call(
      bilal,
      "select id from public.care_courses where id=$1",
      [id],
    );
    expect(direct.rows).toHaveLength(0);
  });
});
