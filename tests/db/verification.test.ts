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
let admin: string;
let patient: string;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  admin = await createAccount(db, "admin", "Demo Administrator");
  patient = await createAccount(db, "patient", "Ayesha Khan");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function status(provider: string) {
  const result = await db.query<{ verification: string }>(
    "select verification from public.provider_profiles where id=$1",
    [provider],
  );
  return result.rows[0].verification;
}
async function pendingProvider(name: string) {
  const id = await verifiedProvider(db, {
    name,
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 30),
  });
  await db.query(
    "update public.provider_profiles set verification='Pending' where id=$1",
    [id],
  );
  return id;
}
const askResubmission = (
  provider: string,
  reason = "Upload a current registration certificate",
) =>
  call(admin, "select public.verify_provider($1,'Resubmission Required',$2)", [
    provider,
    reason,
  ]);

describe("resubmission required (FR-011)", () => {
  it("admin can ask for a resubmission with a decision note", async () => {
    const pro = await pendingProvider("Sara Ahmed");
    await askResubmission(pro);
    expect(await status(pro)).toBe("Resubmission Required");
    const history = await db.query<{ status: string; reason: string }>(
      "select status,reason from public.verification_history where provider_id=$1 order by created_at desc limit 1",
      [pro],
    );
    expect(history.rows[0]).toEqual({
      status: "Resubmission Required",
      reason: "Upload a current registration certificate",
    });
    const note = await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 order by created_at desc limit 1",
      [pro],
    );
    expect(note.rows[0].title).toBe(
      "Application update: Resubmission Required",
    );
  });

  it("a resubmission request needs a note", async () => {
    const pro = await pendingProvider("Hina Malik");
    await expect(askResubmission(pro, " ")).rejects.toThrow(
      "A decision reason is required",
    );
  });

  it("saving the profile sends the application back for review", async () => {
    const pro = await pendingProvider("Zara Noor");
    await askResubmission(pro);
    await call(pro, "select public.save_provider($1,$2,$3,$4,$5,$6,$7,$8)", [
      "Zara Noor",
      "Synthetic updated qualification",
      7,
      "Home nursing",
      ["Peshawar"],
      "Synthetic profile",
      "+920000000000",
      [service],
    ]);
    expect(await status(pro)).toBe("Pending");
  });

  it("uploading a new document sends the application back for review", async () => {
    const pro = await pendingProvider("Maryam Ali");
    await askResubmission(pro);
    const path = `${pro}/${randomUUID()}.pdf`;
    await db.query(
      "insert into storage.objects(bucket_id,name,owner_id) values('credentials',$1,$2)",
      [path, pro],
    );
    await call(
      pro,
      "select public.register_credential($1,current_date+365,'Updated registration')",
      [path],
    );
    expect(await status(pro)).toBe("Pending");
    const history = await db.query<{ status: string; reason: string }>(
      "select status,reason from public.verification_history where provider_id=$1 order by created_at desc limit 1",
      [pro],
    );
    expect(history.rows[0]).toEqual({
      status: "Pending",
      reason: "Professional uploaded a new document",
    });
  });

  it("a professional needing resubmission is not searchable or bookable", async () => {
    const pro = await pendingProvider("Noor Fatima");
    await askResubmission(pro);
    const found = await call(
      patient,
      "select id from public.discover_providers(p_area=>'Peshawar')",
    );
    expect(found.rows.map((row) => row.id)).not.toContain(pro);
    await expect(
      call(patient, "select public.request_booking($1,$2,$3,$4,$5,$6)", [
        service,
        hoursFromNow(48).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        pro,
      ]),
    ).rejects.toThrow("Professional unavailable");
  });

  it("admin can reject after asking for a resubmission, but not verify without a new review", async () => {
    const pro = await pendingProvider("Amna Shah");
    await askResubmission(pro);
    await expect(
      call(admin, "select public.verify_provider($1,'Verified',$2)", [
        pro,
        "Looks fine",
      ]),
    ).rejects.toThrow("Invalid verification transition");
    await call(admin, "select public.verify_provider($1,'Rejected',$2)", [
      pro,
      "No document received",
    ]);
    expect(await status(pro)).toBe("Rejected");
  });
});

describe("experience filter (FR-017)", () => {
  it("filters verified professionals by minimum years of experience", async () => {
    const junior = await verifiedProvider(db, {
      name: "Junior Nurse",
      area: "Mardan",
      serviceId: service,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 30),
    });
    const senior = await verifiedProvider(db, {
      name: "Senior Nurse",
      area: "Mardan",
      serviceId: service,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 30),
    });
    await db.query(
      "update public.provider_profiles set experience_years=3 where id=$1",
      [junior],
    );
    await db.query(
      "update public.provider_profiles set experience_years=8 where id=$1",
      [senior],
    );
    const filtered = await call(
      patient,
      "select id from public.discover_providers(p_area=>'Mardan',p_min_experience=>5)",
    );
    expect(filtered.rows.map((row) => row.id)).toEqual([senior]);
    const all = await call(
      patient,
      "select id from public.discover_providers(p_area=>'Mardan')",
    );
    expect(all.rows.map((row) => row.id).sort()).toEqual(
      [junior, senior].sort(),
    );
  });
});
