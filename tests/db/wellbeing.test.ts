// Patient-reported "how do you feel" check-ins (migration 044): private by default, shared only by choice
// with the professional of a nearby accepted visit, and every professional view audited.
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
let other: string;
let ayesha: string;
let bilal: string;
let admin: string;
let visit: string;
let farVisit: string;

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const fails = async (
  user: string | null,
  sql: string,
  params: unknown[] = [],
) => expect(call(user, sql, params)).rejects.toThrow();

async function acceptedVisit(provider: string, patient: string, hours: number) {
  const start = hoursFromNow(hours);
  const end = new Date(start.getTime() + 3600000);
  const row = await db.query<{ id: string }>(
    `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
     values($1,$2,$3,$4,$5,$5,'Synthetic address','Peshawar','Confirmed',350000,'PKR',gen_random_uuid(),now()) returning id`,
    [patient, service, provider, start.toISOString(), end.toISOString()],
  );
  return row.rows[0].id;
}

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 90),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  other = await verifiedProvider(db, { name: "Other Nurse", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Admin");
  visit = await acceptedVisit(sara, ayesha, 48);
  farVisit = await acceptedVisit(other, ayesha, 24 * 60);
});

describe("wellbeing check-ins", () => {
  it("lets a patient save one check-in a day and replace it", async () => {
    await call(ayesha, "select public.save_wellbeing(3,'Tired')");
    await call(
      ayesha,
      "select public.save_wellbeing(4,' Better after a walk ')",
    );
    const { rows } = await call(ayesha, "select * from public.my_wellbeing()");
    expect(rows).toHaveLength(1);
    expect(rows[0].score).toBe(4);
    expect(rows[0].note).toBe("Better after a walk");
  });

  it("refuses bad scores, long notes and other roles", async () => {
    await fails(ayesha, "select public.save_wellbeing(0)");
    await fails(ayesha, "select public.save_wellbeing(6)");
    await fails(ayesha, "select public.save_wellbeing(3,$1)", [
      "x".repeat(281),
    ]);
    await fails(sara, "select public.save_wellbeing(3)");
    await fails(admin, "select public.save_wellbeing(3)");
    await fails(null, "select public.save_wellbeing(3)");
  });

  it("keeps check-ins private: no other patient, admin or table access sees them", async () => {
    const bilalView = await call(bilal, "select * from public.my_wellbeing()");
    expect(bilalView.rows).toHaveLength(0);
    const adminView = await call(admin, "select * from public.my_wellbeing()");
    expect(adminView.rows).toHaveLength(0);
    await fails(ayesha, "select * from private.wellbeing_checkins");
    await fails(sara, "select * from private.wellbeing_checkins");
  });

  it("shows nothing to the visit's professional until the patient chooses to share", async () => {
    const before = await call(
      sara,
      "select * from public.patient_wellbeing_for($1)",
      [visit],
    );
    expect(before.rows).toHaveLength(0);
    const sharing = await call(
      ayesha,
      "select public.my_wellbeing_sharing() as s",
    );
    expect(sharing.rows[0].s).toBe(false);
  });

  it("once shared, shows the last two weeks to that professional only, and audits each view", async () => {
    await call(ayesha, "select public.set_wellbeing_sharing(true)");
    const seen = await call(
      sara,
      "select * from public.patient_wellbeing_for($1)",
      [visit],
    );
    expect(seen.rows).toHaveLength(1);
    expect(seen.rows[0].score).toBe(4);
    const audit = await db.query(
      "select count(*)::int as n from public.audit_log where actor=$1 and action='wellbeing_viewed' and target=$2",
      [sara, visit],
    );
    expect((audit.rows[0] as { n: number }).n).toBe(1);
    // Another professional, or the right professional on a visit too far away, sees nothing.
    const wrongPro = await call(
      other,
      "select * from public.patient_wellbeing_for($1)",
      [visit],
    );
    expect(wrongPro.rows).toHaveLength(0);
    const far = await call(
      other,
      "select * from public.patient_wellbeing_for($1)",
      [farVisit],
    );
    expect(far.rows).toHaveLength(0);
    const patientCall = await call(
      bilal,
      "select * from public.patient_wellbeing_for($1)",
      [visit],
    );
    expect(patientCall.rows).toHaveLength(0);
  });

  it("stops sharing when the patient turns it off, and erases everything on request", async () => {
    await call(ayesha, "select public.set_wellbeing_sharing(false)");
    const hidden = await call(
      sara,
      "select * from public.patient_wellbeing_for($1)",
      [visit],
    );
    expect(hidden.rows).toHaveLength(0);
    await call(ayesha, "select public.clear_wellbeing()");
    const mine = await call(ayesha, "select * from public.my_wellbeing()");
    expect(mine.rows).toHaveLength(0);
  });
});
