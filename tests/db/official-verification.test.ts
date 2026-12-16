import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  applyMigrations,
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
let ayesha: string;
let sara: string; // verified nurse with a complete checklist
const window = () => ({
  area: "Peshawar",
  serviceId: service,
  availableFrom: hoursFromNow(-2),
  availableTo: hoursFromNow(24 * 60),
});
const nurseKinds = [
  "cnic_front",
  "cnic_back",
  "police_certificate",
  "pnmc_licence",
];

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
/** A Karachi calendar date `days` from today, as YYYY-MM-DD. */
async function day(days: number) {
  const r = await db.query<{ d: string }>(
    "select (private.today()+$1::integer)::text as d",
    [days],
  );
  return r.rows[0].d;
}
/** Puts a file in private storage and registers it as the professional. */
async function upload(
  user: string,
  kind: string,
  opts: { expiry?: string | null; issued?: string | null } = {},
) {
  const path = `${user}/${randomUUID()}.pdf`;
  await db.query(
    "insert into storage.objects(bucket_id,name,owner_id) values('credentials',$1,$2)",
    [path, user],
  );
  const r = await call(
    user,
    "select public.register_document($1,$2,$3,$4) as id",
    [path, kind, opts.expiry ?? null, opts.issued ?? null],
  );
  return r.rows[0].id as string;
}
const checklist = async (user: string, provider: string) =>
  (
    await call(user, "select * from public.verification_checklist($1)", [
      provider,
    ])
  ).rows;
const statusOf = async (provider: string, kind: string) =>
  (await checklist(provider, provider)).find((r) => r.kind === kind)?.status;
const review = (id: string, accept: boolean, note: string | null = null) =>
  call(admin, "select public.review_document($1,$2,$3)", [id, accept, note]);
const titles = async (user: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 order by created_at",
      [user],
    )
  ).rows.map((r) => r.title);
async function newNurse(name: string) {
  const id = await createAccount(db, "provider", name);
  await db.query(
    `update public.provider_profiles set public_name=$2,qualifications='Synthetic qualification',areas=array['Peshawar'] where id=$1`,
    [id, name],
  );
  await db.query(
    "insert into public.provider_services(provider_id,service_id) values($1,$2)",
    [id, service],
  );
  return id;
}
async function eligible(provider: string, startDays: number) {
  const start = new Date(Date.now() + startDays * 86400000);
  const r = await db.query<{ ok: boolean }>(
    "select private.eligible($1,$2,'Peshawar',$3,$4,$5) as ok",
    [
      provider,
      service,
      start.toISOString(),
      new Date(start.getTime() + 3600000).toISOString(),
      new Date(start.getTime() + 5400000).toISOString(),
    ],
  );
  return r.rows[0].ok;
}

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  admin = await createAccount(db, "admin", "Demo Administrator");
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window() });
});

describe("the checklist", () => {
  it("lists what each profession needs, all missing at first", async () => {
    const zara = await newNurse("Zara Noor");
    expect(
      (await checklist(zara, zara)).map((r) => [r.kind, r.status]),
    ).toEqual(nurseKinds.map((k) => [k, "Missing"]));
    const omar = await createAccount(db, "provider", "Omar Farooq");
    await db.query(
      "update public.provider_profiles set profession='physiotherapist' where id=$1",
      [omar],
    );
    expect((await checklist(omar, omar)).map((r) => r.kind)).toEqual([
      "cnic_front",
      "cnic_back",
      "police_certificate",
      "degree",
      "ahpc_certificate",
    ]);
    await expect(checklist(ayesha, zara)).rejects.toThrow("Not permitted");
    await expect(checklist(sara, zara)).rejects.toThrow("Not permitted");
    expect((await checklist(admin, zara)).length).toBe(4);
  });
  it("applies each item's date rule", async () => {
    const zara = await newNurse("Hina Malik");
    await expect(upload(zara, "pnmc_licence")).rejects.toThrow(
      "Enter the expiry date printed on the document",
    );
    const pnmc = await upload(zara, "pnmc_licence", { expiry: await day(400) });
    const cnic = await upload(zara, "cnic_front"); // lifetime CNIC
    await expect(
      upload(zara, "police_certificate", { issued: await day(-400) }),
    ).rejects.toThrow(
      "A police certificate must be issued within the last 12 months",
    );
    await expect(upload(zara, "police_certificate")).rejects.toThrow(
      "A police certificate must be issued within the last 12 months",
    );
    const police = await upload(zara, "police_certificate", {
      issued: await day(-60),
    });
    await expect(upload(zara, "degree")).rejects.toThrow(
      "Choose the document type",
    );
    await expect(upload(zara, "passport")).rejects.toThrow(
      "Choose the document type",
    );
    await expect(
      upload(zara, "pnmc_licence", { expiry: await day(-1) }),
    ).rejects.toThrow("Invalid credential");
    const rows = await db.query<{
      id: string;
      expires_on: string | null;
      review_status: string;
    }>(
      "select id,expires_on::text,review_status from public.credentials where id=any($1)",
      [[pnmc, cnic, police]],
    );
    const by = (id: string) => rows.rows.find((r) => r.id === id)!;
    expect(by(pnmc).expires_on).toBe(await day(400));
    expect(by(cnic).expires_on).toBeNull();
    const expected = await db.query<{ d: string }>(
      "select ((private.today()-60) + interval '12 months')::date::text as d",
    );
    expect(by(police).expires_on).toBe(expected.rows[0].d);
    expect(by(police).review_status).toBe("Waiting");
    const path = `${zara}/${randomUUID()}.pdf`; // never uploaded
    await expect(
      call(zara, "select public.register_document($1,'cnic_back',null,null)", [
        path,
      ]),
    ).rejects.toThrow("Invalid credential");
  });
});

describe("review item by item", () => {
  it("an administrator accepts or asks for a new copy with a reason, and the professional is told", async () => {
    const zara = await newNurse("Nadia Iqbal");
    const first = await upload(zara, "cnic_front", { expiry: await day(900) });
    expect(await statusOf(zara, "cnic_front")).toBe("Waiting for review");
    await expect(review(first, false)).rejects.toThrow(
      "A note is required when asking for a new copy",
    );
    await expect(
      call(zara, "select public.review_document($1,true,null)", [first]),
    ).rejects.toThrow("Not permitted");
    await review(first, false, "The photo is blurry");
    const row = (await checklist(zara, zara)).find(
      (r) => r.kind === "cnic_front",
    )!;
    expect(row).toMatchObject({
      status: "Needs a new copy",
      note: "The photo is blurry",
    });
    expect(await titles(zara)).toContain(
      "Please upload a new copy of your CNIC (front): The photo is blurry",
    );
    const second = await upload(zara, "cnic_front", { expiry: await day(900) });
    expect(await statusOf(zara, "cnic_front")).toBe("Waiting for review");
    await review(second, true);
    expect(await statusOf(zara, "cnic_front")).toBe("Accepted");
    const audit = await db.query(
      "select id from public.audit_log where action='document_reviewed' and target=any($1)",
      [[first, second]],
    );
    expect(audit.rows.length).toBe(2);
  });
  it("an accepted copy close to expiry shows as expiring soon, and an administrator can withdraw it", async () => {
    const zara = await newNurse("Rabia Aslam");
    const doc = await upload(zara, "pnmc_licence", { expiry: await day(20) });
    await review(doc, true);
    expect(await statusOf(zara, "pnmc_licence")).toBe("Expiring soon");
    await review(doc, false, "Not issued by PNMC");
    expect(await statusOf(zara, "pnmc_licence")).toBe("Needs a new copy");
  });
});

describe("registration details", () => {
  it("are stored formatted, masked for the professional, and full for administrators only, audited", async () => {
    const zara = await newNurse("Saima Gul");
    await expect(
      call(zara, "select public.save_registration($1,$2)", ["123", "PNMC-1"]),
    ).rejects.toThrow("Enter a 13-digit CNIC number");
    await expect(
      call(zara, "select public.save_registration($1,$2)", [
        "3520212345671",
        " ",
      ]),
    ).rejects.toThrow("Enter your council registration number");
    await call(zara, "select public.save_registration($1,$2)", [
      "3520212345671",
      "PNMC-12345",
    ]);
    const mine = await call(zara, "select * from public.my_registration()");
    expect(mine.rows[0]).toEqual({
      cnic_masked: "•••••-•••4567-1",
      council: "PNMC",
      registration_number: "PNMC-12345",
      number_checked: false,
      cnic_checked: false,
    });
    const full = await call(
      admin,
      "select cnic,council,registration_number from public.registration_for($1)",
      [zara],
    );
    expect(full.rows[0]).toEqual({
      cnic: "35202-1234567-1",
      council: "PNMC",
      registration_number: "PNMC-12345",
    });
    const audit = await db.query(
      "select id from public.audit_log where action='registration_viewed' and target=$1",
      [zara],
    );
    expect(audit.rows.length).toBe(1);
    await expect(
      call(ayesha, "select * from public.registration_for($1)", [zara]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(sara, "select * from public.registration_for($1)", [zara]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(zara, "select * from public.provider_registration"),
    ).rejects.toThrow();
    expect(
      (await call(ayesha, "select * from public.my_registration()")).rows,
    ).toEqual([]);
    const other = await newNurse("Kiran Shah");
    await expect(
      call(other, "select public.save_registration($1,$2)", [
        "35202-1234567-1",
        "PNMC-999",
      ]),
    ).rejects.toThrow(
      "This CNIC is already registered to another professional",
    );
  });
});

describe("approval", () => {
  it("needs every required item accepted and current and both registration checks", async () => {
    const zara = await newNurse("Farah Javed");
    const ids = [
      await upload(zara, "cnic_front", { expiry: await day(900) }),
      await upload(zara, "cnic_back", { expiry: await day(900) }),
      await upload(zara, "police_certificate", { issued: await day(-10) }),
      await upload(zara, "pnmc_licence", { expiry: await day(700) }),
    ];
    await call(zara, "select public.save_registration($1,$2)", [
      "1730112345678",
      "PNMC-55501",
    ]);
    const approve = () =>
      call(admin, "select public.verify_provider($1,'Verified',$2)", [
        zara,
        "Synthetic checks complete",
      ]);
    const gate =
      "Complete profile, service, accepted documents and registration checks required";
    for (const id of ids.slice(0, 3)) await review(id, true);
    await expect(approve()).rejects.toThrow(gate);
    await review(ids[3], true);
    await expect(approve()).rejects.toThrow(gate);
    await call(admin, "select public.check_registration($1,'number',true)", [
      zara,
    ]);
    await expect(approve()).rejects.toThrow(gate);
    await call(admin, "select public.check_registration($1,'cnic',true)", [
      zara,
    ]);
    await approve();
    const status = await db.query<{ verification: string }>(
      "select verification from public.provider_profiles where id=$1",
      [zara],
    );
    expect(status.rows[0].verification).toBe("Verified");
    await expect(
      call(zara, "select public.check_registration($1,'cnic',true)", [zara]),
    ).rejects.toThrow("Not permitted");
  });
});

describe("eligibility", () => {
  it("drops on expiry, and a waiting renewal does not interrupt the valid copy", async () => {
    const nina = await verifiedProvider(db, { name: "Nina Baig", ...window() });
    await db.query(
      "update public.credentials set expires_on=private.today()+10 where provider_id=$1 and kind='police_certificate'",
      [nina],
    );
    expect(await eligible(nina, 5)).toBe(true);
    expect(await eligible(nina, 12)).toBe(false);
    const renewal = await upload(nina, "police_certificate", {
      issued: await day(-1),
    });
    expect(await eligible(nina, 5)).toBe(true);
    expect(await statusOf(nina, "police_certificate")).toBe("Expiring soon");
    expect(
      (await checklist(nina, nina)).find((r) => r.kind === "police_certificate")
        ?.renewal_waiting,
    ).toBe(true);
    await review(renewal, true);
    expect(await eligible(nina, 12)).toBe(true);
    await db.query(
      "update public.settings set enforce_credential_expiry=false where id",
    );
    await db.query(
      "update public.credentials set review_status='Needs new copy' where provider_id=$1",
      [nina],
    );
    expect(await eligible(nina, 12)).toBe(true);
    await db.query(
      "update public.settings set enforce_credential_expiry=true where id",
    );
    expect(await eligible(nina, 12)).toBe(false);
  });
  it("changing a checked registration number clears the tick and alerts administrators, keeping confirmed visits", async () => {
    const lina = await verifiedProvider(db, {
      name: "Lina Qureshi",
      ...window(),
    });
    const visit = await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(24 * 6).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        lina,
      ],
    );
    await call(lina, "select public.accept_booking($1)", [visit.rows[0].id]);
    const cnic = (
      await db.query<{ cnic: string }>(
        "select cnic from public.provider_registration where provider_id=$1",
        [lina],
      )
    ).rows[0].cnic;
    await call(lina, "select public.save_registration($1,$2)", [
      cnic,
      "PNMC-NEW-1",
    ]);
    const mine = await call(
      lina,
      "select number_checked,cnic_checked from public.my_registration()",
    );
    expect(mine.rows[0]).toEqual({ number_checked: false, cnic_checked: true });
    expect(await titles(admin)).toContain(
      "Lina Qureshi changed their registration number; check it again",
    );
    expect(await eligible(lina, 8)).toBe(false);
    const after = await db.query(
      "select b.status,p.verification from public.bookings b join public.provider_profiles p on p.id=b.provider_id where b.id=$1",
      [visit.rows[0].id],
    );
    expect(after.rows[0]).toEqual({
      status: "Confirmed",
      verification: "Verified",
    });
    await call(admin, "select public.check_registration($1,'number',true)", [
      lina,
    ]);
    expect(await eligible(lina, 8)).toBe(true);
  });
});

describe("expiry reminders", () => {
  const run = async () =>
    (
      await db.query<{ n: number }>(
        "select private.verification_reminders() as n",
      )
    ).rows[0].n;
  it("remind at 30 and 7 days and on expiry, once each, and tell administrators on expiry", async () => {
    const mina = await verifiedProvider(db, {
      name: "Mina Akhtar",
      ...window(),
    });
    await run(); // settle reminders for everyone else
    await db.query(
      "update public.credentials set expires_on=private.today()+20 where provider_id=$1 and kind='police_certificate'",
      [mina],
    );
    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
    const date = (
      await db.query<{ d: string }>(
        "select to_char(private.today()+20,'FMDD Mon YYYY') as d",
      )
    ).rows[0].d;
    expect(await titles(mina)).toContain(
      `Your police certificate expires on ${date}. Upload a new one to keep receiving new visits.`,
    );
    await db.query(
      "update public.credentials set expires_on=private.today()+5 where provider_id=$1 and kind='police_certificate'",
      [mina],
    );
    expect(await run()).toBe(1);
    await db.query(
      "update public.credentials set expires_on=private.today()-1 where provider_id=$1 and kind='police_certificate'",
      [mina],
    );
    expect(await run()).toBe(1);
    expect(await run()).toBe(0);
    expect(await titles(mina)).toContain(
      "Your police certificate has expired. Upload a new one to receive new visits again.",
    );
    expect(await titles(admin)).toContain(
      "Mina Akhtar's police certificate has expired",
    );
  });
  it("a missed day sends only the most urgent stage, and only verified professionals are reminded", async () => {
    const rida = await verifiedProvider(db, { name: "Rida Ali", ...window() });
    await db.query(
      "update public.credentials set expires_on=private.today()+5 where provider_id=$1 and kind='pnmc_licence'",
      [rida],
    );
    await db.query(
      "update public.provider_profiles set verification='Pending' where id=$1",
      [rida],
    );
    expect(await run()).toBe(0);
    await db.query(
      "update public.provider_profiles set verification='Verified' where id=$1",
      [rida],
    );
    expect(await run()).toBe(1);
    expect(
      (await titles(rida)).filter((t) =>
        t.startsWith("Your PNMC licence expires on"),
      ).length,
    ).toBe(1);
    await expect(
      call(rida, "select private.verification_reminders()"),
    ).rejects.toThrow();
  });
});

describe("search", () => {
  it("shows which professionals have a complete, checked list", async () => {
    const legacy = await verifiedProvider(db, {
      name: "Uzma Rafiq",
      ...window(),
    });
    await db.query(
      "delete from public.provider_registration where provider_id=$1",
      [legacy],
    );
    const rows = await call(
      ayesha,
      "select id,documents_checked from public.discover_providers(p_area=>'Peshawar')",
    );
    expect(rows.rows.find((r) => r.id === sara)?.documents_checked).toBe(true);
    expect(rows.rows.find((r) => r.id === legacy)?.documents_checked).toBe(
      false,
    );
  });
});

describe("professionals verified before the checklist", () => {
  it("keep their status, their old documents count as other documents, and they are told what to upload", async () => {
    const older = await freshDatabase({ through: "025_visit_safety.sql" });
    const svc = await seedService(older);
    const hira = await verifiedProvider(older, {
      name: "Hira Khan",
      area: "Peshawar",
      serviceId: svc,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 30),
    });
    await applyMigrations(older, { after: "025_visit_safety.sql" });
    const docs = await older.query(
      "select kind,review_status from public.credentials where provider_id=$1",
      [hira],
    );
    expect(docs.rows).toEqual([{ kind: "other", review_status: "Accepted" }]);
    const profile = await older.query(
      "select verification from public.provider_profiles where id=$1",
      [hira],
    );
    expect(profile.rows[0]).toEqual({ verification: "Verified" });
    const notes = await older.query<{ title: string }>(
      "select title from public.notifications where user_id=$1",
      [hira],
    );
    expect(notes.rows.map((n) => n.title)).toContain(
      "New verification checklist: upload your CNIC, police certificate and licence documents to keep receiving new visits",
    );
  });
});
