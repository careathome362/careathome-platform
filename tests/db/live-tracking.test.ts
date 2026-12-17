// Live visit tracking (B4): who may share and see a professional's way to a visit, and that
// nothing is kept once the trip is over.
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
let service: string, sara: string, hina: string, ayesha: string;
let bilal: string, admin: string;
const home = { lat: 34.0151, lng: 71.5249 };
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
let slot = 0;
async function visit(startHours: number) {
  slot++;
  const r = await call(
    ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6,p_lat=>$7,p_lng=>$8) as id",
    [
      service,
      hoursFromNow(24 * 5 + slot * 3).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
      home.lat,
      home.lng,
    ],
  );
  const id = r.rows[0].id as string;
  await call(sara, "select public.accept_booking($1)", [id]);
  // Earlier test visits move out of the way so the professional is free now.
  await db.query(
    "update public.bookings set starts_at=starts_at+make_interval(days=>60,hours=>$3*3),ends_at=ends_at+make_interval(days=>60,hours=>$3*3),busy_until=busy_until+make_interval(days=>60,hours=>$3*3) where provider_id=$1 and id<>$2 and starts_at<now()+interval '1 day'",
    [sara, id, slot],
  );
  await db.query(
    "update public.bookings set starts_at=now()+make_interval(mins=>$2),ends_at=now()+make_interval(mins=>$2+60),busy_until=now()+make_interval(mins=>$2+90) where id=$1",
    [id, Math.round(startHours * 60)],
  );
  return id;
}
const trip = async (user: string, id: string) =>
  (await call(user, "select * from public.trip_for($1)", [id])).rows[0];
const rows = async (id: string) =>
  (
    await db.query("select * from private.visit_trips where booking_id=$1", [
      id,
    ])
  ).rows.length;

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

describe("live tracking", () => {
  it("lets the professional share their way and the patient follow it", async () => {
    const id = await visit(1);
    await call(sara, "select public.start_trip($1,$2,$3,$4)", [
      id,
      34.0,
      71.5,
      30,
    ]);
    const seen = await trip(ayesha, id);
    expect(seen.active).toBe(true);
    expect(seen.lat).toBeCloseTo(34.0);
    expect(seen.home_lat).toBeCloseTo(home.lat);
    const note = await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 and booking_id=$2",
      [ayesha, id],
    );
    expect(note.rows.map((r) => r.title)).toContain(
      "Your professional is on the way",
    );
    // A newer position replaces the old one: no trail is kept.
    await db.query(
      "update private.visit_trips set located_at=now()-interval '1 minute' where booking_id=$1",
      [id],
    );
    const shared = await call(
      sara,
      "select public.share_trip_position($1,$2,$3,$4) as ok",
      [id, 34.01, 71.52, 15],
    );
    expect(shared.rows[0].ok).toBe(true);
    expect((await trip(ayesha, id)).lat).toBeCloseTo(34.01);
    expect(await rows(id)).toBe(1);
    expect((await trip(admin, id)).active).toBe(true);
  });

  it("keeps the trip from everyone else", async () => {
    const id = await visit(1);
    await call(sara, "select public.start_trip($1)", [id]);
    for (const user of [bilal, hina])
      await expect(trip(user, id)).rejects.toThrow(/Not permitted/);
    await expect(
      call(hina, "select public.start_trip($1)", [id]),
    ).rejects.toThrow();
    await expect(
      call(hina, "select public.share_trip_position($1,34,71)", [id]),
    ).resolves.toBeDefined();
    expect((await trip(ayesha, id)).lat).toBeNull();
    await expect(
      call(ayesha, "select public.start_trip($1)", [id]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      db.query("set role authenticated; select * from private.visit_trips"),
    ).rejects.toThrow();
    await db.query("reset role");
  });

  it("only opens from 3 hours before a confirmed visit", async () => {
    const id = await visit(5);
    await expect(
      call(sara, "select public.start_trip($1)", [id]),
    ).rejects.toThrow(/3 hours/);
  });

  it("deletes the position when the visit starts or sharing stops", async () => {
    const id = await visit(0.25);
    await call(sara, "select public.start_trip($1,34,71,10)", [id]);
    await call(sara, "select public.start_visit(p_booking=>$1)", [id]);
    expect(await rows(id)).toBe(0);
    expect((await trip(ayesha, id)).active).toBe(false);

    const other = await visit(1);
    await call(sara, "select public.start_trip($1,34,71,10)", [other]);
    await call(sara, "select public.stop_trip($1)", [other]);
    expect(await rows(other)).toBe(0);
    const stopped = await call(
      sara,
      "select public.share_trip_position($1,34,71) as ok",
      [other],
    );
    expect(stopped.rows[0].ok).toBe(false);
  });

  it("ends by itself once the visit window has passed", async () => {
    const id = await visit(1);
    await call(sara, "select public.start_trip($1,34,71,10)", [id]);
    await db.query(
      "update public.bookings set starts_at=now()-interval '3 hours',ends_at=now()-interval '2 hours',busy_until=now()-interval '90 minutes' where id=$1",
      [id],
    );
    // Moving the time ends the trip at once; the window check covers trips left behind.
    expect(await rows(id)).toBe(0);
    expect((await trip(ayesha, id)).active).toBe(false);
  });
});
