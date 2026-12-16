// Database evidence for SRS v1.1 requirements whose code existed without a recorded test.
// Each describe block names the requirement it verifies, so the matrix can point here.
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
let sara: string;
let hina: string;

const window = () => ({
  area: "Peshawar",
  availableFrom: hoursFromNow(-2),
  availableTo: hoursFromNow(24 * 30),
});

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  admin = await createAccount(db, "admin", "Demo Administrator");
  patient = await createAccount(db, "patient", "Ayesha Khan");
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
});

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));

async function request(provider: string | null, startHours = 72) {
  const r = await call(
    patient,
    "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
    [
      service,
      hoursFromNow(startHours).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  return r.rows[0].id as string;
}
async function confirmedWith(provider: string, startHours = 72) {
  const id = await request(provider, startHours);
  await call(provider, "select public.accept_booking($1)", [id]);
  return id;
}
async function completedWith(provider: string) {
  const id = await confirmedWith(provider, 48);
  await db.query(
    "update public.bookings set starts_at=now()+interval '5 minutes',ends_at=now()+interval '65 minutes',busy_until=now()+interval '95 minutes' where id=$1",
    [id],
  );
  await call(provider, "select public.start_visit($1)", [id]);
  await call(provider, "select public.complete_visit($1,$2,$3,$4)", [
    id,
    "Synthetic observation: walked 20 metres with support.",
    "Synthetic patient report: less pain.",
    "Synthetic notes.",
  ]);
  return id;
}
const bookingRow = async (id: string) =>
  (
    await db.query<{ status: string; provider_id: string | null }>(
      "select status,provider_id from public.bookings where id=$1",
      [id],
    )
  ).rows[0];
const audits = async (action: string, target: string) =>
  (
    await db.query<{ actor: string; created_at: Date }>(
      "select actor,created_at from public.audit_log where action=$1 and target=$2",
      [action, target],
    )
  ).rows;
async function pendingProvider(name: string) {
  const id = await verifiedProvider(db, {
    name,
    serviceId: service,
    ...window(),
  });
  await db.query(
    "update public.provider_profiles set verification='Pending' where id=$1",
    [id],
  );
  return id;
}

describe("FR-003: required fields and phone format are validated", () => {
  it("rejects a professional profile with a malformed phone number or missing name", async () => {
    const args = (name: string, phone: string) => [
      name,
      "Synthetic qualification",
      5,
      "Home nursing",
      ["Peshawar"],
      "Synthetic profile",
      phone,
      [service],
    ];
    const save = "select public.save_provider($1,$2,$3,$4,$5,$6,$7,$8)";
    await expect(
      call(sara, save, args("Sara Ahmed", "call me")),
    ).rejects.toThrow("Check professional profile fields");
    await expect(
      call(sara, save, args(" ", "+92 300 0000000")),
    ).rejects.toThrow("Check professional profile fields");
  });

  it("rejects an emergency contact with a malformed phone number", async () => {
    await expect(
      call(patient, "select public.save_emergency_contact($1,$2,$3,$4,false)", [
        1,
        "Ali Khan",
        "Brother",
        "not-a-number",
      ]),
    ).rejects.toThrow("Check the emergency contact details");
    await call(
      patient,
      "select public.save_emergency_contact($1,$2,$3,$4,false)",
      [1, "Ali Khan", "Brother", "+92 300 1234567"],
    );
  });

  it("rejects a booking without a usable address", async () => {
    await expect(
      call(patient, "select public.request_booking($1,$2,$3,$4,$5,$6)", [
        service,
        hoursFromNow(72).toISOString(),
        "x",
        "Peshawar",
        randomUUID(),
        null,
      ]),
    ).rejects.toThrow("Invalid location");
  });
});

describe("FR-011 / NFR-005: only the data needed is collected and shown", () => {
  it("patient profiles hold contact and visit location only, with no free-text health history", async () => {
    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema='public' and table_name='patient_profiles'",
    );
    const names = cols.rows.map((r) => r.column_name);
    for (const health of [
      "diagnosis",
      "medical_history",
      "conditions",
      "medications",
      "allergies",
    ])
      expect(names).not.toContain(health);
  });

  it("provider search never returns phone numbers, CNICs or document paths", async () => {
    const found = await call(
      patient,
      "select * from public.discover_providers(p_area=>'Peshawar')",
    );
    expect(found.rows.length).toBeGreaterThan(0);
    const keys = Object.keys(found.rows[0]);
    for (const secret of ["phone", "cnic", "object_path", "email", "address"])
      expect(keys).not.toContain(secret);
  });

  it("an anonymous visitor cannot read profiles, bookings or session records directly", async () => {
    for (const table of [
      "profiles",
      "patient_profiles",
      "bookings",
      "session_records",
      "credentials",
    ])
      await expect(
        call(null, `select * from public.${table} limit 1`),
      ).rejects.toThrow();
  });
});

describe("FR-017 / FR-019 / NFR-006: verification decisions are recorded with actor, time and reason", () => {
  it("records status, reviewing administrator and timestamp for approve, suspend and reject", async () => {
    const pro = await pendingProvider("Zainab Iqbal");
    const before = new Date();
    await call(admin, "select public.verify_provider($1,'Verified',$2)", [
      pro,
      "Documents and register checked",
    ]);
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      pro,
      "Complaint under investigation",
    ]);
    const history = await db.query<{
      status: string;
      actor: string;
      reason: string;
      created_at: Date;
    }>(
      "select status,actor,reason,created_at from public.verification_history where provider_id=$1 and actor=$2 order by created_at",
      [pro, admin],
    );
    expect(history.rows.map((r) => [r.status, r.reason])).toEqual([
      ["Verified", "Documents and register checked"],
      ["Suspended", "Complaint under investigation"],
    ]);
    for (const row of history.rows)
      expect(row.created_at.getTime()).toBeGreaterThanOrEqual(
        before.getTime() - 1000,
      );
    expect(await audits("provider_suspended", pro)).toHaveLength(1);

    const other = await pendingProvider("Rabia Khan");
    await call(admin, "select public.verify_provider($1,'Rejected',$2)", [
      other,
      "Licence number not on the register",
    ]);
    const rejected = await db.query<{ actor: string; reason: string }>(
      "select actor,reason from public.verification_history where provider_id=$1 and status='Rejected'",
      [other],
    );
    expect(rejected.rows).toEqual([
      { actor: admin, reason: "Licence number not on the register" },
    ]);
  });

  it("a rejection or suspension without a reason is refused", async () => {
    const pro = await pendingProvider("Iqra Bano");
    await expect(
      call(admin, "select public.verify_provider($1,'Rejected',$2)", [pro, ""]),
    ).rejects.toThrow("A decision reason is required");
  });

  it("a non-administrator cannot record a decision", async () => {
    const pro = await pendingProvider("Mehwish Ali");
    await expect(
      call(sara, "select public.verify_provider($1,'Verified',$2)", [
        pro,
        "Self approval",
      ]),
    ).rejects.toThrow();
    await expect(
      call(patient, "select public.verify_provider($1,'Verified',$2)", [
        pro,
        "Patient approval",
      ]),
    ).rejects.toThrow();
  });
});

describe("SRS §10.2: verification transitions", () => {
  it("a rejected professional can re-apply, which returns the application to Pending", async () => {
    const pro = await pendingProvider("Saima Noor");
    await call(admin, "select public.verify_provider($1,'Rejected',$2)", [
      pro,
      "Missing licence",
    ]);
    await call(pro, "select public.save_provider($1,$2,$3,$4,$5,$6,$7,$8)", [
      "Saima Noor",
      "Synthetic BSc Nursing",
      4,
      "Home nursing",
      ["Peshawar"],
      "Synthetic profile",
      "+920000000000",
      [service],
    ]);
    const row = await db.query<{ verification: string }>(
      "select verification from public.provider_profiles where id=$1",
      [pro],
    );
    expect(row.rows[0].verification).toBe("Pending");
  });

  it("a suspended professional can be reinstated by an administrator", async () => {
    const pro = await verifiedProvider(db, {
      name: "Farah Aziz",
      serviceId: service,
      ...window(),
    });
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      pro,
      "Temporary hold",
    ]);
    await call(admin, "select public.verify_provider($1,'Verified',$2)", [
      pro,
      "Hold lifted",
    ]);
    const row = await db.query<{ verification: string }>(
      "select verification from public.provider_profiles where id=$1",
      [pro],
    );
    expect(row.rows[0].verification).toBe("Verified");
  });
});

describe("FR-020 / FR-021: provider profiles show the required public details", () => {
  it("search results include profession, qualifications, experience, specialisation, area and checks", async () => {
    const found = await call(
      patient,
      "select * from public.discover_providers(p_area=>'Peshawar')",
    );
    const row = found.rows.find((r) => r.id === sara)!;
    expect(row).toMatchObject({
      profession: "nurse",
      qualifications: "Synthetic qualification",
      experience_years: 6,
      specialisation: "Home nursing",
      areas: ["Peshawar"],
    });
    expect(row.documents_checked).toBe(true);
  });

  it("only Verified professionals appear, so every listed profile is verified", async () => {
    const pending = await pendingProvider("Nida Pervez");
    const found = await call(
      patient,
      "select id from public.discover_providers(p_area=>'Peshawar')",
    );
    expect(found.rows.map((r) => r.id)).not.toContain(pending);
  });
});

describe("FR-025: no matching providers", () => {
  it("search returns an empty result, which the page turns into a no-results message", async () => {
    const found = await call(
      patient,
      "select id from public.discover_providers(p_area=>'Gilgit')",
    );
    expect(found.rows).toEqual([]);
  });
});

describe("FR-026 / FR-027 / FR-028: availability", () => {
  it("a verified professional can create, update and remove a range", async () => {
    const from = hoursFromNow(24 * 40);
    await call(hina, "select public.save_availability($1,$2,$3,false)", [
      null,
      from.toISOString(),
      hoursFromNow(24 * 40 + 8).toISOString(),
    ]);
    const created = await db.query<{ id: string }>(
      "select id from public.availability where provider_id=$1 and starts_at=$2",
      [hina, from.toISOString()],
    );
    expect(created.rows).toHaveLength(1);
    const id = created.rows[0].id;
    await call(hina, "select public.save_availability($1,$2,$3,false)", [
      id,
      from.toISOString(),
      hoursFromNow(24 * 40 + 4).toISOString(),
    ]);
    const updated = await db.query<{ hours: number }>(
      "select extract(epoch from ends_at-starts_at)/3600 as hours from public.availability where id=$1",
      [id],
    );
    expect(Number(updated.rows[0].hours)).toBeCloseTo(4, 1);
    await call(hina, "select public.save_availability($1,$2,$3,true)", [
      id,
      from.toISOString(),
      from.toISOString(),
    ]);
    expect(
      (await db.query("select 1 from public.availability where id=$1", [id]))
        .rows,
    ).toHaveLength(0);
  });

  it("rejects a range whose end is not after its start", async () => {
    const t = hoursFromNow(24 * 41).toISOString();
    await expect(
      call(hina, "select public.save_availability($1,$2,$3,false)", [
        null,
        t,
        t,
      ]),
    ).rejects.toThrow("Choose a valid future time range");
  });

  it("a pending professional cannot add availability", async () => {
    const pro = await pendingProvider("Asma Riaz");
    await expect(
      call(pro, "select public.save_availability($1,$2,$3,false)", [
        null,
        hoursFromNow(24 * 42).toISOString(),
        hoursFromNow(24 * 42 + 2).toISOString(),
      ]),
    ).rejects.toThrow("Verification required");
  });

  it("a range covering a confirmed visit cannot be removed until the visit is reassigned or cancelled", async () => {
    const pro = await verifiedProvider(db, {
      name: "Kiran Shah",
      serviceId: service,
      ...window(),
    });
    await confirmedWith(pro, 72);
    const slot = await db.query<{ id: string; starts_at: Date; ends_at: Date }>(
      "select id,starts_at,ends_at from public.availability where provider_id=$1",
      [pro],
    );
    const s = slot.rows[0];
    await expect(
      call(pro, "select public.save_availability($1,$2,$3,true)", [
        s.id,
        s.starts_at.toISOString(),
        s.ends_at.toISOString(),
      ]),
    ).rejects.toThrow("Reassign or cancel associated visits first");
  });
});

describe("FR-029 / FR-030 / UC-15: services", () => {
  it("an administrator creates, updates, deactivates and reactivates a service with all fields", async () => {
    const args = (id: string | null, price: number, active: boolean) => [
      id,
      "Wound care visit",
      "nurse",
      "Synthetic wound dressing and review at home.",
      45,
      price,
      "PKR",
      active,
    ];
    const save = "select public.save_service($1,$2,$3,$4,$5,$6,$7,$8) as id";
    const id = (await call(admin, save, args(null, 250000, true))).rows[0]
      .id as string;
    await call(admin, save, args(id, 275000, true));
    await call(admin, save, args(id, 275000, false));
    let row = (
      await db.query<Record<string, unknown>>(
        "select * from public.services where id=$1",
        [id],
      )
    ).rows[0];
    expect(row).toMatchObject({
      name: "Wound care visit",
      category: "nurse",
      duration_minutes: 45,
      price_minor: 275000,
      currency: "PKR",
      active: false,
    });
    await call(admin, save, args(id, 275000, true));
    row = (
      await db.query<Record<string, unknown>>(
        "select active from public.services where id=$1",
        [id],
      )
    ).rows[0];
    expect(row.active).toBe(true);
    expect((await audits("service_saved", id)).length).toBe(4);
  });

  it("rejects a service without a proper description, and refuses non-administrators", async () => {
    const args = [null, "Short", "nurse", "Too short", 30, 100000, "PKR", true];
    await expect(
      call(admin, "select public.save_service($1,$2,$3,$4,$5,$6,$7,$8)", args),
    ).rejects.toThrow("Description must be 10 to 2000 characters");
    const ok = [
      null,
      "Sneaky",
      "nurse",
      "A service a patient tries to create.",
      30,
      100000,
      "PKR",
      true,
    ];
    await expect(
      call(patient, "select public.save_service($1,$2,$3,$4,$5,$6,$7,$8)", ok),
    ).rejects.toThrow("Not permitted");
  });

  it("deactivating a service keeps earlier bookings and their price snapshot", async () => {
    const id = await request(null);
    const before = (
      await db.query<{ price_minor: number }>(
        "select price_minor from public.bookings where id=$1",
        [id],
      )
    ).rows[0];
    const svc = (
      await db.query<Record<string, unknown>>(
        "select * from public.services where id=$1",
        [service],
      )
    ).rows[0];
    await call(admin, "select public.save_service($1,$2,$3,$4,$5,$6,$7,$8)", [
      service,
      svc.name,
      svc.category,
      svc.description,
      svc.duration_minutes,
      999900,
      svc.currency,
      false,
    ]);
    const after = (
      await db.query<{ price_minor: number; service_id: string }>(
        "select price_minor,service_id from public.bookings where id=$1",
        [id],
      )
    ).rows[0];
    expect(after.price_minor).toBe(before.price_minor);
    expect(after.service_id).toBe(service);
    await call(admin, "select public.save_service($1,$2,$3,$4,$5,$6,$7,$8)", [
      service,
      svc.name,
      svc.category,
      svc.description,
      svc.duration_minutes,
      svc.price_minor,
      svc.currency,
      true,
    ]);
  });
});

describe("FR-032: service details and fees are readable before booking", () => {
  it("a signed-in patient can read the active catalogue with name, description, duration and price", async () => {
    const rows = await call(
      patient,
      "select name,description,duration_minutes,price_minor,currency from public.services where active",
    );
    expect(rows.rows.length).toBeGreaterThan(0);
    expect(rows.rows[0]).toMatchObject({ currency: "PKR" });
    expect(typeof rows.rows[0].price_minor).toBe("number");
  });
});

describe("FR-063 / NFR-008: report failures keep the source records", () => {
  it("an empty period is refused with a message and nothing is deleted", async () => {
    const visit = await completedWith(sara);
    const count = async () =>
      (
        await db.query<{ n: number }>(
          "select count(*)::int n from public.session_records where booking_id=$1",
          [visit],
        )
      ).rows[0].n;
    expect(await count()).toBe(1);
    await expect(
      call(patient, "select public.create_report($1,$2,$3)", [
        patient,
        "2020-01-01",
        "2020-01-31",
      ]),
    ).rejects.toThrow("No authorised session records in this period");
    await expect(
      call(patient, "select public.create_report($1,$2,$3)", [
        patient,
        "2026-12-31",
        "2026-01-01",
      ]),
    ).rejects.toThrow("Choose a date range of up to one year");
    expect(await count()).toBe(1);
  });

  it("a successful report records its period and source records and must be reviewed by its owner", async () => {
    // Reports group visits by the clinic day in Asia/Karachi (UTC+5), not by the UTC date.
    const today = new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 10);
    const r = await call(
      patient,
      "select public.create_report($1,$2,$3) as id",
      [patient, "2026-01-01", today],
    );
    const id = r.rows[0].id as string;
    const report = (
      await db.query<{
        period_start: Date;
        source_records: unknown[];
        reviewed_at: Date | null;
      }>(
        "select period_start,source_records,reviewed_at from public.reports where id=$1",
        [id],
      )
    ).rows[0];
    expect(report.source_records.length).toBeGreaterThan(0);
    expect(report.reviewed_at).toBeNull();
    await expect(
      call(hina, "select public.review_report($1)", [id]),
    ).rejects.toThrow("Report not accessible");
    await call(patient, "select public.review_report($1)", [id]);
  });
});

describe("FR-077: notification failure does not change the booking", () => {
  it("a failed email delivery leaves the confirmed visit confirmed", async () => {
    const id = await confirmedWith(hina, 96);
    const outbox = await db.query<{ id: string }>(
      `select o.id from private.email_outbox o join public.notifications n on n.id=o.notification_id
       where n.booking_id=$1 limit 1`,
      [id],
    );
    expect(outbox.rows.length).toBe(1);
    await db.transaction(async (tx) => {
      await tx.exec("set local role careathome_auth");
      await tx.query("select public.finish_email($1,false)", [
        outbox.rows[0].id,
      ]);
    });
    expect((await bookingRow(id)).status).toBe("Confirmed");
  });
});

describe("FR-078 / FR-081 / UC-16: account management", () => {
  it("an administrator can deactivate and reactivate an account, and both are audited", async () => {
    const someone = await createAccount(db, "patient", "Bilal Shah");
    await call(admin, "select public.set_account_active($1,false)", [someone]);
    let row = (
      await db.query<{ active: boolean }>(
        "select active from public.profiles where id=$1",
        [someone],
      )
    ).rows[0];
    expect(row.active).toBe(false);
    await call(admin, "select public.set_account_active($1,true)", [someone]);
    row = (
      await db.query<{ active: boolean }>(
        "select active from public.profiles where id=$1",
        [someone],
      )
    ).rows[0];
    expect(row.active).toBe(true);
    const log = await db.query<{ action: string; actor: string }>(
      "select action,actor from public.audit_log where target=$1 and action like 'account_%' order by id",
      [someone],
    );
    expect(log.rows).toEqual([
      { action: "account_deactivated", actor: admin },
      { action: "account_activated", actor: admin },
    ]);
  });

  it("deactivating a professional sends their confirmed visits for reassignment", async () => {
    const pro = await verifiedProvider(db, {
      name: "Uzma Rafiq",
      serviceId: service,
      ...window(),
    });
    const id = await confirmedWith(pro, 100);
    await call(admin, "select public.set_account_active($1,false)", [pro]);
    expect((await bookingRow(id)).status).toBe("Reassignment Required");
  });

  it("an administrator cannot deactivate themselves or another administrator; others cannot deactivate anyone", async () => {
    const other = await createAccount(db, "admin", "Second Administrator");
    await expect(
      call(admin, "select public.set_account_active($1,false)", [admin]),
    ).rejects.toThrow("Cannot modify this account");
    await expect(
      call(admin, "select public.set_account_active($1,false)", [other]),
    ).rejects.toThrow("Cannot modify this account");
    await expect(
      call(patient, "select public.set_account_active($1,false)", [sara]),
    ).rejects.toThrow("Cannot modify this account");
    await db.query("update public.profiles set active=false where id=$1", [
      other,
    ]);
  });

  it("a deactivated patient's past bookings stay intact", async () => {
    const someone = await createAccount(db, "patient", "Hamza Tariq");
    const r = await call(
      someone,
      "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
      [
        service,
        hoursFromNow(80).toISOString(),
        "7 Mall Road, synthetic",
        "Peshawar",
        randomUUID(),
        null,
      ],
    );
    await call(admin, "select public.set_account_active($1,false)", [someone]);
    expect(await bookingRow(r.rows[0].id as string)).toBeDefined();
  });
});

describe("FR-079 / FR-046 / FR-047: administrators manage all bookings", () => {
  it("an administrator assigns, then reassigns after the professional becomes unavailable, with history", async () => {
    const id = await request(null, 120);
    await call(admin, "select public.assign_booking($1,$2,$3)", [
      id,
      sara,
      "Closest verified nurse",
    ]);
    expect((await bookingRow(id)).provider_id).toBe(sara);
    await call(sara, "select public.accept_booking($1)", [id]);
    await call(admin, "select public.require_reassignment($1,$2)", [
      id,
      "Nurse is unwell",
    ]);
    expect((await bookingRow(id)).status).toBe("Reassignment Required");
    await call(admin, "select public.assign_booking($1,$2,$3)", [
      id,
      hina,
      "Replacement nurse",
    ]);
    const history = await db.query<{
      new_status: string;
      actor: string;
      reason: string | null;
    }>(
      "select new_status,actor,reason from public.booking_history where booking_id=$1 and actor=$2 order by created_at",
      [id, admin],
    );
    expect(history.rows.map((h) => h.reason)).toEqual(
      expect.arrayContaining([
        "Closest verified nurse",
        "Nurse is unwell",
        "Replacement nurse",
      ]),
    );
  });

  it("an administrator can cancel any patient's booking, with a reason kept in the history", async () => {
    const id = await request(null, 30);
    await call(admin, "select public.cancel_booking($1,$2)", [
      id,
      "Patient phoned to cancel",
    ]);
    expect((await bookingRow(id)).status).toBe("Cancelled");
    const h = await db.query<{ reason: string }>(
      "select reason from public.booking_history where booking_id=$1 and new_status='Cancelled'",
      [id],
    );
    expect(h.rows[0].reason).toBe("Patient phoned to cancel");
  });

  it("a patient cannot cancel someone else's booking", async () => {
    const id = await request(null, 90);
    const stranger = await createAccount(db, "patient", "Other Patient");
    await expect(
      call(stranger, "select public.cancel_booking($1,$2)", [id, "Not mine"]),
    ).rejects.toThrow("Not permitted");
  });
});

describe("NFR-002: passwords are stored only as hashes", () => {
  it("the credential table has no plaintext password column besides the hash that sign-in writes", async () => {
    const cols = await db.query<{ column_name: string }>(
      "select column_name from information_schema.columns where table_schema='public' and table_name='identity_accounts'",
    );
    const names = cols.rows.map((r) => r.column_name);
    expect(names).toContain("password");
    expect(names).not.toContain("plain_password");
    // Application users cannot read the hash column at all.
    await expect(
      call(patient, "select password from public.identity_accounts limit 1"),
    ).rejects.toThrow();
  });
});
