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

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    serviceId: service,
    ...window,
  });
  hina = await verifiedProvider(db, {
    name: "Hina Malik",
    serviceId: service,
    ...window,
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const fails = (p: Promise<unknown>) =>
  p.then(
    () => "",
    (e: Error) => e.message,
  );
const setMobile = (user: string, phone: string, consent = true) =>
  db.query("select private.set_mobile($1,$2,$3)", [user, phone, consent]);

describe("required mobile number (migration 061)", () => {
  it("asks patients and professionals without a number, never administrators", async () => {
    const needed = async (user: string) =>
      (await call(user, "select public.mobile_needed() as v")).rows[0].v;
    expect(await needed(ayesha)).toBe(true);
    expect(await needed(admin)).toBe(false);
    await setMobile(ayesha, "+923001111111");
    expect(await needed(ayesha)).toBe(false);
    const row = await db.query<{ phoneConsentAt: Date | null }>(
      'select "phoneConsentAt" from public.identity_users where id=$1',
      [ayesha],
    );
    expect(row.rows[0].phoneConsentAt).not.toBeNull();
  });

  it("gives one number to one account, verified or not", async () => {
    expect(await fails(setMobile(bilal, "+923001111111"))).toMatch(
      /already linked/,
    );
    expect(
      await fails(
        db.query(
          'update public.identity_users set "phoneNumber"=$2 where id=$1',
          [bilal, "+923001111111"],
        ),
      ),
    ).toMatch(/identity_users_one_phone|duplicate/);
    const free = await db.query<{ ok: boolean }>(
      "select private.phone_available('+923001111111') as ok",
    );
    expect(free.rows[0].ok).toBe(false);
  });

  it("needs a Pakistani mobile and the contact agreement", async () => {
    expect(await fails(setMobile(bilal, "+44770090012"))).toMatch(/Pakistani/);
    expect(await fails(setMobile(bilal, "+923002222222", false))).toMatch(
      /Agree/,
    );
  });

  it("records adding and changing a number in the audit log", async () => {
    await setMobile(bilal, "+923002222222");
    await setMobile(bilal, "+923002222223");
    const audit = await db.query<{ action: string }>(
      "select action from public.audit_log where target=$1 and action like 'mobile_%' order by created_at",
      [bilal],
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      "mobile_added",
      "mobile_changed",
    ]);
  });

  it("lets only an administrator list numbers and free one typed by mistake", async () => {
    expect(
      await fails(call(ayesha, "select * from public.admin_account_phones()")),
    ).toBe("");
    expect(
      (await call(ayesha, "select * from public.admin_account_phones()")).rows,
    ).toEqual([]);
    const listed = await call(
      admin,
      "select * from public.admin_account_phones()",
    );
    expect(listed.rows.some((r) => r.phone === "+923001111111")).toBe(true);
    expect(
      await fails(call(ayesha, "select public.admin_free_mobile($1)", [bilal])),
    ).toMatch(/Not permitted/);
    await call(admin, "select public.admin_free_mobile($1)", [bilal]);
    const row = await db.query<{ phoneNumber: string | null }>(
      'select "phoneNumber" from public.identity_users where id=$1',
      [bilal],
    );
    expect(row.rows[0].phoneNumber).toBeNull();
    await setMobile(bilal, "+923002222222");
  });
});

describe("phone numbers on a visit (migration 061)", () => {
  async function visit(provider: string, hours = 72) {
    const r = await call(
      ayesha,
      "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
      [
        service,
        hoursFromNow(hours).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        provider,
      ],
    );
    return r.rows[0].id as string;
  }
  const phones = async (user: string, booking: string) =>
    (await call(user, "select * from public.visit_phones($1)", [booking]))
      .rows[0];

  it("shows numbers only after the professional accepts, and only to the two people and admins", async () => {
    const id = await visit(sara);
    expect((await phones(sara, id)).patient_phone).toBeNull();
    expect((await phones(ayesha, id)).provider_phone).toBeNull();
    await call(sara, "select public.accept_booking($1)", [id]);
    expect((await phones(sara, id)).patient_phone).toBe("+923001111111");
    expect((await phones(sara, id)).provider_phone).toBeNull();
    expect((await phones(ayesha, id)).provider_phone).toMatch(/^\+923/);
    expect(await fails(phones(hina, id))).toMatch(/Not permitted/);
    expect(await fails(phones(bilal, id))).toMatch(/Not permitted/);
    const seen = await phones(admin, id);
    expect(seen.patient_phone).toBe("+923001111111");
  });

  it("uses the visit contact number the patient gave, and only the patient can set it", async () => {
    const id = await visit(hina);
    await call(ayesha, "select public.set_visit_contact($1,$2)", [
      id,
      "+923009999999",
    ]);
    expect(
      await fails(
        call(bilal, "select public.set_visit_contact($1,$2)", [
          id,
          "+923008888888",
        ]),
      ),
    ).toMatch(/Not permitted/);
    expect(
      await fails(
        call(ayesha, "select public.set_visit_contact($1,$2)", [id, "12345"]),
      ),
    ).toMatch(/Pakistani/);
    await call(hina, "select public.accept_booking($1)", [id]);
    expect((await phones(hina, id)).patient_phone).toBe("+923009999999");
    expect((await phones(ayesha, id)).patient_phone).toBe("+923009999999");
  });

  it("hides numbers a day after the visit ends", async () => {
    const id = await visit(sara, 120);
    await call(sara, "select public.accept_booking($1)", [id]);
    await db.query("set session_replication_role=replica");
    await db.query(
      "update public.bookings set starts_at=now()-interval '3 days', ends_at=now()-interval '3 days'+interval '1 hour', busy_until=now()-interval '3 days'+interval '1 hour' where id=$1",
      [id],
    );
    await db.query("set session_replication_role=origin");
    expect((await phones(sara, id)).patient_phone).toBeNull();
    expect((await phones(ayesha, id)).provider_phone).toBeNull();
  });
});
