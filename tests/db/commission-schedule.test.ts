// Commission schedule (supervisor's note): rates change over time with notice, a history and a reason,
// and each visit keeps the rate in force when it was booked.
import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let service: string, sara: string, ayesha: string, admin: string;
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const days = (n: number) => new Date(Date.now() + n * 86400000).toISOString();
let slot = 0;
const book = async () =>
  (
    await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(24 * 3 + ++slot * 3).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    )
  ).rows[0].id as string;
const rate = async (id: string) =>
  Number(
    (
      await db.query<{ c: string }>(
        "select commission_percent as c from public.bookings where id=$1",
        [id],
      )
    ).rows[0].c,
  );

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
  admin = await createAccount(db, "admin", "Demo Administrator");
});

describe("commission schedule", () => {
  it("starts from the launch rate", async () => {
    const r = await call(admin, "select * from public.commission_schedule()");
    expect(r.rows).toHaveLength(1);
    expect(r.rows[0].state).toBe("current");
    expect(Number(r.rows[0].percent)).toBe(0);
  });

  it("needs 7 days' notice to raise the rate, and tells professionals", async () => {
    await expect(
      call(admin, "select public.schedule_commission(10,$1,'Platform costs')", [
        days(2),
      ]),
    ).rejects.toThrow(/7 days notice/);
    const id = (
      await call(
        admin,
        "select public.schedule_commission(10,$1,'Platform costs') as id",
        [days(8)],
      )
    ).rows[0].id as string;
    const note = await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 and event_key like 'commission:%'",
      [sara],
    );
    expect(note.rows[0].title).toMatch(
      /^CareAtHome commission changes to 10% for visits booked from /,
    );
    // Visits booked now still use today's rate.
    expect(await rate(await book())).toBe(0);
    // Only one change may wait at a time; it can be cancelled before it starts.
    await expect(
      call(admin, "select public.schedule_commission(12,$1,'Again')", [
        days(9),
      ]),
    ).rejects.toThrow(/Cancel the scheduled change first/);
    await call(admin, "select public.cancel_commission_change($1)", [id]);
    const after = await call(
      admin,
      "select * from public.commission_schedule()",
    );
    expect(after.rows.find((r) => r.id === id)?.state).toBe("cancelled");
  });

  it("applies a scheduled rate to visits booked once it starts", async () => {
    const id = (
      await call(
        admin,
        "select public.schedule_commission(8,$1,'Agreed with the team') as id",
        [days(8)],
      )
    ).rows[0].id as string;
    // Time passes: the change is now in force.
    await db.query(
      "update private.commission_rates set starts_at=now()-interval '1 minute' where id=$1",
      [id],
    );
    expect(await rate(await book())).toBe(8);
    const shown = await call(
      sara,
      "select * from public.commission_schedule()",
    );
    expect(shown.rows[0].state).toBe("current");
    expect(shown.rows[0].set_by).toBeNull();
  });

  it("lets a lower rate start at once", async () => {
    await call(admin, "select public.schedule_commission(5,null,'Promotion')");
    expect(await rate(await book())).toBe(5);
    const current = await call(
      admin,
      "select public.current_commission() as c",
    );
    expect(Number(current.rows[0].c)).toBe(5);
  });

  it("is only for administrators to change", async () => {
    for (const user of [sara, ayesha])
      await expect(
        call(user, "select public.schedule_commission(1,null,'Nope')"),
      ).rejects.toThrow(/Not permitted/);
    await expect(
      call(ayesha, "select * from public.commission_schedule()"),
    ).rejects.toThrow(/Not permitted/);
  });
});
