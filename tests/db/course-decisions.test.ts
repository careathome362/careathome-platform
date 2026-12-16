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
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 40),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const isoDay = (d: Date) => {
  const local = new Date(d.getTime() + 5 * 3600000);
  return local.getUTCDay() === 0 ? 7 : local.getUTCDay();
};
async function course(
  patient: string,
  first: Date,
  weekdays: number[],
  visits: number,
  provider: string | null = sara,
) {
  const result = await call(
    patient,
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
async function visits(id: string) {
  const result = await db.query<{
    id: string;
    status: string;
    provider_id: string | null;
    accepted_at: Date | null;
  }>(
    "select id,status,provider_id,accepted_at from public.bookings where course_id=$1 order by starts_at",
    [id],
  );
  return result.rows;
}
const statuses = async (id: string) => (await visits(id)).map((v) => v.status);
const accept = (user: string, id: string) =>
  call(user, "select public.accept_course($1)", [id]);
const decline = (user: string, id: string, reason = "Outside my area") =>
  call(user, "select public.decline_course($1,$2)", [id, reason]);

describe("deciding on a care course", () => {
  it("accepting confirms every visit", async () => {
    const id = await course(ayesha, karachiOn(1, 10), [1, 4], 4);
    await accept(sara, id);
    const rows = await visits(id);
    expect(rows.map((v) => v.status)).toEqual([
      "Confirmed",
      "Confirmed",
      "Confirmed",
      "Confirmed",
    ]);
    expect(rows.every((v) => v.accepted_at !== null)).toBe(true);
  });

  it("declining returns every visit to the queue with a decline each", async () => {
    const id = await course(ayesha, karachiOn(2, 10), [2], 3);
    await decline(sara, id);
    const rows = await visits(id);
    expect(rows.map((v) => v.status)).toEqual([
      "Pending Assignment",
      "Pending Assignment",
      "Pending Assignment",
    ]);
    expect(rows.every((v) => v.provider_id === null)).toBe(true);
    const declines = await db.query(
      "select d.id from public.booking_declines d join public.bookings b on b.id=d.booking_id where b.course_id=$1",
      [id],
    );
    expect(declines.rows).toHaveLength(3);
  });

  it("declining needs a reason", async () => {
    const id = await course(ayesha, karachiOn(2, 12), [2], 2);
    await expect(decline(sara, id, " ")).rejects.toThrow("Reason is required");
  });

  it("another professional cannot accept the course", async () => {
    const id = await course(ayesha, karachiOn(2, 14), [2], 2);
    await expect(accept(hina, id)).rejects.toThrow("Request is no longer open");
  });

  it("overlapping courses: the second accept confirms nothing", async () => {
    const first = karachiOn(3, 14);
    const a = await course(ayesha, first, [3], 2);
    const b = await course(
      bilal,
      new Date(first.getTime() + 30 * 60000),
      [3],
      2,
    );
    await accept(sara, a);
    await expect(accept(sara, b)).rejects.toThrow(
      "You are no longer available for this visit",
    );
    expect(await statuses(b)).toEqual(["Requested", "Requested"]);
  });

  it("cancelling one pending visit then accepting confirms the rest", async () => {
    const id = await course(ayesha, karachiOn(5, 10), [5], 3);
    const [firstVisit] = await visits(id);
    await call(ayesha, "select public.cancel_booking($1,$2)", [
      firstVisit.id,
      "Busy that day",
    ]);
    await accept(sara, id);
    expect(await statuses(id)).toEqual(["Cancelled", "Confirmed", "Confirmed"]);
  });

  it("admin offer needs acceptance and skips decliners", async () => {
    const id = await course(ayesha, karachiOn(6, 10), [6], 2);
    await decline(sara, id);
    await expect(
      call(admin, "select public.offer_course($1,$2,$3)", [
        id,
        sara,
        "Second try",
      ]),
    ).rejects.toThrow("This professional already declined this visit");
    await call(admin, "select public.offer_course($1,$2,$3)", [
      id,
      hina,
      "Hina covers Saturdays",
    ]);
    expect(await statuses(id)).toEqual(["Requested", "Requested"]);
    await accept(hina, id);
    expect(await statuses(id)).toEqual(["Confirmed", "Confirmed"]);
  });

  it("patient can choose another professional for the course after a decline", async () => {
    const id = await course(ayesha, karachiOn(7, 10), [7], 2);
    await decline(sara, id);
    await call(ayesha, "select public.choose_course_provider($1,$2)", [
      id,
      hina,
    ]);
    const rows = await visits(id);
    expect(rows.map((v) => [v.status, v.provider_id])).toEqual([
      ["Requested", hina],
      ["Requested", hina],
    ]);
  });

  it("cancel_course cancels future visits and skips those inside the cutoff for patients", async () => {
    // Its own professional, so the visit 20 hours ahead never clashes with other tests' visits.
    const noor = await verifiedProvider(db, {
      name: "Noor Fatima",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 40),
    });
    const first = hoursFromNow(20);
    const id = await course(ayesha, first, [isoDay(first)], 2, noor);
    await accept(noor, id);
    const cancelled = await call(
      ayesha,
      "select public.cancel_course($1,$2) as n",
      [id, "Moving away"],
    );
    expect(cancelled.rows[0].n).toBe(1);
    expect(await statuses(id)).toEqual(["Confirmed", "Cancelled"]);
    const other = await course(bilal, karachiOn(4, 16), [4], 2);
    const byAdmin = await call(
      admin,
      "select public.cancel_course($1,$2) as n",
      [other, "Duplicate course"],
    );
    expect(byAdmin.rows[0].n).toBe(2);
  });

  it("single-visit actions refuse course visits", async () => {
    const id = await course(ayesha, karachiOn(1, 16), [1], 2);
    const [visit] = await visits(id);
    await expect(
      call(sara, "select public.accept_booking($1)", [visit.id]),
    ).rejects.toThrow("Use the course actions for this visit");
    await expect(
      call(sara, "select public.decline_booking($1,$2)", [
        visit.id,
        "Outside my area",
      ]),
    ).rejects.toThrow("Use the course actions for this visit");
    await decline(sara, id);
    await expect(
      call(admin, "select public.assign_booking($1,$2,$3)", [
        visit.id,
        hina,
        "Single offer",
      ]),
    ).rejects.toThrow("Use the course actions for this visit");
    await expect(
      call(ayesha, "select public.choose_provider($1,$2)", [visit.id, hina]),
    ).rejects.toThrow("Use the course actions for this visit");
  });

  it("course visits reschedule only after acceptance", async () => {
    const id = await course(ayesha, karachiOn(2, 16), [2], 2);
    const [visit] = await visits(id);
    const later = new Date(
      new Date(karachiOn(2, 16)).getTime() + 2 * 3600000,
    ).toISOString();
    await expect(
      call(ayesha, "select public.reschedule_booking($1,$2,$3)", [
        visit.id,
        later,
        "Later suits me",
      ]),
    ).rejects.toThrow(
      "Reschedule course visits after the professional accepts",
    );
    await accept(sara, id);
    await call(ayesha, "select public.reschedule_booking($1,$2,$3)", [
      visit.id,
      later,
      "Later suits me",
    ]);
    const moved = await db.query<{ starts_at: Date }>(
      "select starts_at from public.bookings where id=$1",
      [visit.id],
    );
    expect(new Date(moved.rows[0].starts_at).toISOString()).toBe(later);
  });
});
