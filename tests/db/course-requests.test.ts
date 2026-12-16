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
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function requestCourse(opts: {
  first: Date;
  weekdays: number[];
  visits: number;
  provider?: string | null;
  key?: string;
}) {
  const result = await call(
    ayesha,
    "select public.request_course($1,$2,$3::integer[],$4,$5,$6,$7,$8) as id",
    [
      service,
      opts.first.toISOString(),
      opts.weekdays,
      opts.visits,
      "12 Garden Lane, synthetic",
      "Peshawar",
      opts.key ?? randomUUID(),
      opts.provider ?? null,
    ],
  );
  return result.rows[0].id as string;
}
async function visits(course: string) {
  const result = await db.query<{
    status: string;
    provider_id: string | null;
    respond_by: Date | null;
    starts_at: Date;
  }>(
    "select status,provider_id,respond_by,starts_at from public.bookings where course_id=$1 order by starts_at",
    [course],
  );
  return result.rows;
}
async function scheduleFor(first: Date, weekdays: number[], count: number) {
  const result = await db.query<{ dates: Date[] }>(
    "select public.course_schedule($1,$2::integer[],$3) as dates",
    [first.toISOString(), weekdays, count],
  );
  return result.rows[0].dates.map((d) => new Date(d));
}

describe("requesting a care course", () => {
  it("course with an eligible professional creates pending visits sharing one deadline", async () => {
    const first = karachiOn(1, 10);
    const rows = await visits(
      await requestCourse({
        first,
        weekdays: [1, 4],
        visits: 4,
        provider: sara,
      }),
    );
    expect(rows).toHaveLength(4);
    expect(new Set(rows.map((r) => r.status))).toEqual(new Set(["Requested"]));
    expect(new Set(rows.map((r) => r.provider_id))).toEqual(new Set([sara]));
    expect(
      new Set(rows.map((r) => new Date(r.respond_by!).getTime())).size,
    ).toBe(1);
    const expected = Math.min(
      hoursFromNow(24).getTime(),
      first.getTime() - 12 * 3600000,
    );
    expect(
      Math.abs(new Date(rows[0].respond_by!).getTime() - expected),
    ).toBeLessThan(60000);
  });

  it("course without a professional waits in the queue", async () => {
    const rows = await visits(
      await requestCourse({
        first: karachiOn(2, 11),
        weekdays: [2],
        visits: 3,
      }),
    );
    expect(rows.map((r) => r.status)).toEqual([
      "Pending Assignment",
      "Pending Assignment",
      "Pending Assignment",
    ]);
    expect(rows.every((r) => r.provider_id === null)).toBe(true);
  });

  it("a clash on any date refuses the whole course", async () => {
    const first = karachiOn(3, 15);
    const dates = await scheduleFor(first, [3], 4);
    await db.query(
      "insert into public.time_off(provider_id,starts_at,ends_at,reason) values($1,$2,$3,'Synthetic leave')",
      [
        sara,
        new Date(dates[2].getTime() - 3600000).toISOString(),
        new Date(dates[2].getTime() + 3 * 3600000).toISOString(),
      ],
    );
    const key = randomUUID();
    await expect(
      requestCourse({ first, weekdays: [3], visits: 4, provider: sara, key }),
    ).rejects.toThrow("Professional unavailable");
    const courses = await db.query(
      "select id from public.care_courses where request_key=$1",
      [key],
    );
    expect(courses.rows).toHaveLength(0);
  });

  it("course_conflicts lists exactly the clashing dates", async () => {
    const dates = await scheduleFor(karachiOn(3, 15), [3], 4);
    const result = await call(
      ayesha,
      "select public.course_conflicts($1,$2,$3,$4::timestamptz[]) as clashes",
      [sara, service, "Peshawar", dates.map((d) => d.toISOString())],
    );
    expect(
      (result.rows[0].clashes as Date[]).map((d) => new Date(d).getTime()),
    ).toEqual([dates[2].getTime()]);
  });

  it("course_candidates excludes someone busy on one date", async () => {
    const dates = await scheduleFor(karachiOn(3, 15), [3], 4);
    const result = await call(
      ayesha,
      "select id from public.course_candidates($1,$2,$3::timestamptz[])",
      [service, "Peshawar", dates.map((d) => d.toISOString())],
    );
    const ids = result.rows.map((r) => r.id);
    expect(ids).toContain(hina);
    expect(ids).not.toContain(sara);
  });

  it("retrying with the same key returns the same course", async () => {
    const key = randomUUID();
    const opts = {
      first: karachiOn(5, 9),
      weekdays: [5],
      visits: 2,
      provider: sara,
      key,
    };
    const one = await requestCourse(opts);
    const two = await requestCourse(opts);
    expect(two).toBe(one);
    expect(await visits(one)).toHaveLength(2);
  });

  it("first visit inside the notice period is refused", async () => {
    const first = hoursFromNow(10);
    const local = new Date(first.getTime() + 5 * 3600000);
    const dow = local.getUTCDay() === 0 ? 7 : local.getUTCDay();
    await expect(
      requestCourse({ first, weekdays: [dow], visits: 2, provider: sara }),
    ).rejects.toThrow("Visit too soon for a decision");
  });
});
