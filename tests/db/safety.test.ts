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
let service: string;
let sara: string;
let hina: string;
let ayesha: string;
let bilal: string;
let admin: string;
const home = { lat: 34.0151, lng: 71.5249 };
const address = "12 Garden Lane, synthetic";
/** A point the given number of metres due north of home. */
const north = (m: number) => home.lat + (m / 6371000) * (180 / Math.PI);

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
let slot = 0;
/** A confirmed visit for the patient (Sara by default), moved so it starts `startHours` from now. */
async function visit(opts: {
  patient?: string;
  provider?: string;
  where?: string;
  startHours: number;
  lat?: number;
  lng?: number;
}) {
  slot++;
  const provider = opts.provider ?? sara;
  const r = await call(
    opts.patient ?? ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6,p_lat=>$7,p_lng=>$8) as id",
    [
      service,
      hoursFromNow(24 * 5 + slot * 3).toISOString(),
      opts.where ?? address,
      "Peshawar",
      randomUUID(),
      provider,
      opts.lat ?? null,
      opts.lng ?? null,
    ],
  );
  const id = r.rows[0].id as string;
  await call(provider, "select public.accept_booking($1)", [id]);
  await db.query(
    "update public.bookings set starts_at=now()+make_interval(mins=>$2),ends_at=now()+make_interval(mins=>$2+60),busy_until=now()+make_interval(mins=>$2+90) where id=$1",
    [id, Math.round(opts.startHours * 60)],
  );
  return id;
}
const start = (
  id: string,
  lat: number | null,
  lng: number | null,
  accuracy: number | null = 20,
) =>
  call(
    sara,
    "select public.start_visit(p_booking=>$1,p_lat=>$2,p_lng=>$3,p_accuracy=>$4)",
    [id, lat, lng, accuracy],
  );
const finish = (
  id: string,
  lat: number | null,
  lng: number | null,
  accuracy: number | null = 20,
) =>
  call(
    sara,
    "select public.complete_visit(p_booking=>$1,p_observations=>$2,p_patient_report=>$3,p_notes=>$4,p_lat=>$5,p_lng=>$6,p_accuracy=>$7)",
    [
      id,
      "Synthetic observation.",
      "Synthetic report.",
      "Synthetic notes.",
      lat,
      lng,
      accuracy,
    ],
  );
const adminTitles = async () =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1",
      [admin],
    )
  ).rows.map((r) => r.title);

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
  for (const p of [ayesha, bilal])
    await db.query(
      "update public.patient_profiles set address=$2,area='Peshawar' where id=$1",
      [p, address],
    );
  await call(ayesha, "select public.save_home_location($1,$2,$3)", [
    home.lat,
    home.lng,
    25,
  ]);
});

describe("distance", () => {
  it("measures metres between two positions", async () => {
    const r = await db.query<{ zero: number; km: number }>(
      "select private.distance_m($1,$2,$1,$2) as zero, private.distance_m($1,$2,$3,$2) as km",
      [home.lat, home.lng, north(1000)],
    );
    expect(r.rows[0].zero).toBe(0);
    expect(Math.abs(r.rows[0].km - 1000)).toBeLessThan(1);
  });
});

describe("visit location", () => {
  it("a request at the home address copies the home spot; another address does not", async () => {
    const pinned = await visit({ startHours: 30 });
    const other = await visit({
      startHours: 40,
      where: "45 Canal Road, synthetic",
    });
    const rows = await db.query<{ id: string; visit_lat: number | null }>(
      "select id,visit_lat from public.bookings where id=any($1)",
      [[pinned, other]],
    );
    expect(rows.rows.find((r) => r.id === pinned)?.visit_lat).toBeCloseTo(
      home.lat,
      6,
    );
    expect(rows.rows.find((r) => r.id === other)?.visit_lat).toBeNull();
  });
  it("a position sent with the request is used, and invalid positions are refused", async () => {
    const id = await visit({
      startHours: 50,
      where: "45 Canal Road, synthetic",
      lat: 34.1,
      lng: 71.6,
    });
    const row = await db.query<{ visit_lat: number }>(
      "select visit_lat from public.bookings where id=$1",
      [id],
    );
    expect(row.rows[0].visit_lat).toBeCloseTo(34.1, 6);
    await expect(visit({ startHours: 60, lat: 95, lng: 71 })).rejects.toThrow(
      "Location must be a valid position",
    );
    await expect(visit({ startHours: 60, lat: 34 })).rejects.toThrow(
      "Location must be a valid position",
    );
  });
  it("saving a home spot pins upcoming visits at that address; changing the address clears it", async () => {
    const same = await visit({
      patient: bilal,
      startHours: 70,
      where: "  12 GARDEN LANE, synthetic ",
    });
    const elsewhere = await visit({
      patient: bilal,
      startHours: 80,
      where: "45 Canal Road, synthetic",
    });
    await call(
      bilal,
      "select public.save_home_location($1,$2,$3)",
      [34.02, 71.53, 15],
    );
    const rows = await db.query<{ id: string; visit_lat: number | null }>(
      "select id,visit_lat from public.bookings where id=any($1)",
      [[same, elsewhere]],
    );
    expect(rows.rows.find((r) => r.id === same)?.visit_lat).toBeCloseTo(
      34.02,
      6,
    );
    expect(rows.rows.find((r) => r.id === elsewhere)?.visit_lat).toBeNull();
    await call(bilal, "select public.update_patient_profile($1,$2,$3)", [
      "Bilal Shah",
      "9 New Street, synthetic",
      "Peshawar",
    ]);
    const profile = await db.query<{ home_lat: number | null }>(
      "select home_lat from public.patient_profiles where id=$1",
      [bilal],
    );
    expect(profile.rows[0].home_lat).toBeNull();
    await expect(
      call(bilal, "select public.save_home_location($1,$2,$3)", [34, 200, 10]),
    ).rejects.toThrow("Location must be a valid position");
    await expect(
      call(sara, "select public.save_home_location($1,$2,$3)", [34, 71, 10]),
    ).rejects.toThrow("Not permitted");
  });
});

describe("check-in and check-out", () => {
  it("records each check, allows for accuracy, and flags a far finish for the administrators", async () => {
    const id = await visit({ startHours: -3 });
    await start(id, north(800), home.lng, 400);
    await finish(id, north(2100), home.lng, 30);
    const checks = await call(
      admin,
      "select * from public.visit_checks_for($1) order by checked_at",
      [id],
    );
    expect(checks.rows.map((c) => [c.kind, c.flag])).toEqual([
      ["start", null],
      ["finish", "far"],
    ]);
    expect(Math.round(Number(checks.rows[0].distance_m))).toBe(800);
    expect(await adminTitles()).toContain(
      "Visit finished 2.1 km from the address · Sara Ahmed · Peshawar",
    );
  });
  it("a start without location still starts the visit and is flagged", async () => {
    const id = await visit({ startHours: -6 });
    await start(id, null, null, null);
    const status = await db.query<{ status: string }>(
      "select status from public.bookings where id=$1",
      [id],
    );
    expect(status.rows[0].status).toBe("In Progress");
    const checks = await call(
      sara,
      "select kind,flag from public.visit_checks_for($1)",
      [id],
    );
    expect(checks.rows).toEqual([{ kind: "start", flag: "no_location" }]);
    expect(await adminTitles()).toContain(
      "Visit started without location · Sara Ahmed · Peshawar",
    );
  });
  it("a visit with no pin records the position without a flag or alert", async () => {
    const before = (await adminTitles()).length;
    const id = await visit({
      startHours: -9,
      where: "45 Canal Road, synthetic",
    });
    await start(id, 34.5, 71.9);
    const checks = await call(
      admin,
      "select flag,distance_m,lat from public.visit_checks_for($1)",
      [id],
    );
    expect(checks.rows[0]).toMatchObject({ flag: null, distance_m: null });
    expect(Number(checks.rows[0].lat)).toBeCloseTo(34.5, 6);
    expect((await adminTitles()).length).toBe(before);
    await expect(start(id, 34.5, 71.9)).rejects.toThrow();
  });
  it("the patient sees times only; outsiders see nothing", async () => {
    const id = await visit({ startHours: -12 });
    await start(id, north(40), home.lng);
    const mine = await call(
      ayesha,
      "select * from public.visit_checks_for($1)",
      [id],
    );
    expect(mine.rows[0]).toMatchObject({
      kind: "start",
      lat: null,
      lng: null,
      accuracy_m: null,
      distance_m: null,
      flag: null,
    });
    expect(mine.rows[0].checked_at).toBeTruthy();
    const own = await call(
      sara,
      "select distance_m from public.visit_checks_for($1)",
      [id],
    );
    expect(Math.round(Number(own.rows[0].distance_m))).toBe(40);
    await expect(
      call(bilal, "select * from public.visit_checks_for($1)", [id]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(hina, "select * from public.visit_checks_for($1)", [id]),
    ).rejects.toThrow("Not permitted");
  });
});

describe("SOS", () => {
  let now: string;
  beforeAll(async () => {
    now = await visit({ startHours: 0.3 });
  });
  it("the patient's SOS is an urgent safety report that alerts every administrator at once", async () => {
    const r = await call(ayesha, "select public.raise_sos($1,$2,$3) as id", [
      now,
      home.lat,
      home.lng,
    ]);
    const report = await db.query(
      "select category,urgent,sos,booking_id,lat,reporter from public.concern_reports where id=$1",
      [r.rows[0].id],
    );
    expect(report.rows[0]).toMatchObject({
      category: "Safety concern",
      urgent: true,
      sos: true,
      booking_id: now,
      reporter: ayesha,
    });
    expect(await adminTitles()).toContain(
      "SOS: Ayesha Khan needs help on a visit in Peshawar",
    );
    const mine = await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1",
      [ayesha],
    );
    expect(mine.rows.map((n) => n.title)).toContain(
      "SOS alert sent to the care team",
    );
    const audit = await db.query(
      "select id from public.audit_log where action='sos_raised' and target=$1",
      [r.rows[0].id],
    );
    expect(audit.rows.length).toBe(1);
  });
  it("a second press within 10 minutes returns the same alert", async () => {
    const first = await call(ayesha, "select public.raise_sos($1) as id", [
      now,
    ]);
    const again = await call(ayesha, "select public.raise_sos($1) as id", [
      now,
    ]);
    expect(again.rows[0].id).toBe(first.rows[0].id);
    const count = await db.query(
      "select id from public.concern_reports where booking_id=$1 and sos and reporter=$2",
      [now, ayesha],
    );
    expect(count.rows.length).toBe(1);
  });
  it("the accepted professional can send one too, even after 5 reports today; others cannot", async () => {
    for (let i = 0; i < 5; i++)
      await db.query(
        "insert into public.concern_reports(reporter,category,description) values($1,'Other','Synthetic earlier report')",
        [sara],
      );
    // A bad position never blocks an SOS; it is stored without one.
    const r = await call(sara, "select public.raise_sos($1,$2,$3) as id", [
      now,
      91,
      0,
    ]);
    const report = await db.query(
      "select lat,lng from public.concern_reports where id=$1",
      [r.rows[0].id],
    );
    expect(report.rows[0]).toEqual({ lat: null, lng: null });
    await expect(
      call(hina, "select public.raise_sos($1)", [now]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(bilal, "select public.raise_sos($1)", [now]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(admin, "select public.raise_sos($1)", [now]),
    ).rejects.toThrow("Not permitted");
  });
  it("SOS does not count toward the daily report limit", async () => {
    for (let i = 0; i < 4; i++)
      await db.query(
        "insert into public.concern_reports(reporter,category,description) values($1,'Other','Synthetic earlier report')",
        [ayesha],
      );
    await call(ayesha, "select public.report_concern($1,$2,$3)", [
      "Other",
      "Synthetic fifth report today.",
      now,
    ]);
    await expect(
      call(ayesha, "select public.report_concern($1,$2,$3)", [
        "Other",
        "Synthetic sixth report today.",
        now,
      ]),
    ).rejects.toThrow("You can report at most 5 concerns a day");
  });
  it("only from 1 hour before to 2 hours after the visit", async () => {
    const later = await visit({ startHours: 3 });
    await expect(
      call(ayesha, "select public.raise_sos($1)", [later]),
    ).rejects.toThrow(
      "SOS is available from 1 hour before to 2 hours after the visit",
    );
    const past = await visit({ startHours: -4.5 });
    await expect(
      call(ayesha, "select public.raise_sos($1)", [past]),
    ).rejects.toThrow(
      "SOS is available from 1 hour before to 2 hours after the visit",
    );
  });
});

describe("emergency contacts", () => {
  const save = (
    user: string,
    position: number,
    name: string,
    phone: string,
    remove = false,
  ) =>
    call(user, "select public.save_emergency_contact($1,$2,$3,$4,$5)", [
      position,
      name,
      "Son",
      phone,
      remove,
    ]);
  it("patients keep up to two valid contacts", async () => {
    await save(ayesha, 1, "Omar Khan", "+92 300 0000001");
    await save(ayesha, 2, "Zainab Khan", "+92 300 0000002");
    await save(ayesha, 1, "Omar Khan", "+92 300 0000009");
    await expect(
      save(ayesha, 3, "Third Person", "+92 300 0000003"),
    ).rejects.toThrow("Add up to 2 emergency contacts");
    await expect(save(ayesha, 2, "Z", "+92 300 0000002")).rejects.toThrow(
      "Check the emergency contact details",
    );
    await expect(save(ayesha, 2, "Zainab Khan", "call me")).rejects.toThrow(
      "Check the emergency contact details",
    );
    await expect(
      save(sara, 1, "Someone Else", "+92 300 0000004"),
    ).rejects.toThrow("Not permitted");
    const id = await visit({ startHours: -15 });
    const rows = await call(
      ayesha,
      "select slot,name,phone from public.emergency_contacts_for($1) order by slot",
      [id],
    );
    expect(rows.rows).toEqual([
      { slot: 1, name: "Omar Khan", phone: "+92 300 0000009" },
      { slot: 2, name: "Zainab Khan", phone: "+92 300 0000002" },
    ]);
    await save(ayesha, 2, "", "", true);
    expect(
      (
        await call(
          ayesha,
          "select slot from public.emergency_contacts_for($1)",
          [id],
        )
      ).rows,
    ).toEqual([{ slot: 1 }]);
    expect(
      (
        await call(
          ayesha,
          "select slot,name from public.my_emergency_contacts()",
        )
      ).rows,
    ).toEqual([{ slot: 1, name: "Omar Khan" }]);
    expect(
      (await call(sara, "select * from public.my_emergency_contacts()")).rows,
    ).toEqual([]);
  });
  it("the professional sees them only after their own SOS on that visit; every outside read is audited", async () => {
    const sosVisit = await visit({ provider: hina, startHours: -0.5 });
    const otherVisit = await visit({ provider: hina, startHours: -18 });
    await expect(
      call(hina, "select * from public.emergency_contacts_for($1)", [sosVisit]),
    ).rejects.toThrow("Not permitted");
    await call(hina, "select public.raise_sos($1)", [sosVisit]);
    const seen = await call(
      hina,
      "select name from public.emergency_contacts_for($1)",
      [sosVisit],
    );
    expect(seen.rows).toEqual([{ name: "Omar Khan" }]);
    await expect(
      call(hina, "select * from public.emergency_contacts_for($1)", [
        otherVisit,
      ]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(sara, "select * from public.emergency_contacts_for($1)", [sosVisit]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(bilal, "select * from public.emergency_contacts_for($1)", [
        sosVisit,
      ]),
    ).rejects.toThrow("Not permitted");
    await call(admin, "select * from public.emergency_contacts_for($1)", [
      otherVisit,
    ]);
    const audit = await db.query<{ actor: string }>(
      "select actor from public.audit_log where action='emergency_contacts_viewed' and target=any($1)",
      [[sosVisit, otherVisit]],
    );
    expect(audit.rows.map((a) => a.actor).sort()).toEqual([hina, admin].sort());
  });
  it("contacts are not readable from the table directly", async () => {
    await expect(
      call(ayesha, "select * from public.emergency_contacts"),
    ).rejects.toThrow();
    await expect(
      call(admin, "select * from public.visit_checks"),
    ).rejects.toThrow();
  });
});
