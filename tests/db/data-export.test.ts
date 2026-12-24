// Personal data export (migration 046): right of access and portability.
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
let ayesha: string;
let bilal: string;

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const exportFor = async (user: string) => {
  await db.query(
    "update public.audit_log set created_at=now()-interval '1 hour' where action='data_export'",
  );
  const { rows } = await call(user, "select public.my_data_export() as data");
  return rows[0].data as Record<string, unknown> & {
    account: Record<string, unknown>;
  };
};

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(48),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  const start = hoursFromNow(-30);
  const end = new Date(start.getTime() + 3600000);
  const booking = await db.query<{ id: string }>(
    `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
     values($1,$2,$3,$4,$5,$5,'House 7, Synthetic Street','Peshawar','Completed',350000,'PKR',gen_random_uuid(),now()) returning id`,
    [ayesha, service, sara, start.toISOString(), end.toISOString()],
  );
  await db.query(
    "update public.bookings set own_supplies=true,supplies_note='Synthetic gloves at home' where id=$1",
    [booking.rows[0].id],
  );
  await db.query(
    `insert into private.visit_supplies(booking_id,provider_id,name,quantity,unit_price_minor,status)
     values($1,$2,'Synthetic dressing kit',1,30000,'Approved')`,
    [booking.rows[0].id, sara],
  );
  await db.query(
    `insert into private.family_links(patient_id,email,name,relationship,level)
     values($1,'omar@example.test','Omar Synthetic','Brother','updates')`,
    [ayesha],
  );
  await db.query(
    `insert into public.session_records(booking_id,patient_id,provider_id,service_id,visit_at,observations,author,author_name)
     values($1,$2,$3,$4,$5,'Synthetic blood pressure note',$3,'Sara Ahmed')`,
    [booking.rows[0].id, ayesha, sara, service, start.toISOString()],
  );
  await db.query(
    "insert into private.wellbeing_checkins(patient_id,day,score,note) values($1,current_date,4,'Synthetic feeling')",
    [ayesha],
  );
  await db.query(
    "insert into public.support_requests(user_id,subject,message) values($1,'Bilal question','Synthetic')",
    [bilal],
  );
});

describe("download my data", () => {
  it("gives a patient their account, visits, records and check-ins", async () => {
    const data = await exportFor(ayesha);
    expect(data.account.name).toBe("Ayesha Khan");
    expect(data.account.role).toBe("patient");
    const visits = data.visits as { address: string; professional: string }[];
    expect(visits).toHaveLength(1);
    expect(visits[0].address).toBe("House 7, Synthetic Street");
    expect(visits[0].professional).toBe("Sara Ahmed");
    expect(JSON.stringify(data.care_records)).toContain(
      "Synthetic blood pressure note",
    );
    expect(JSON.stringify(data.wellbeing_checkins)).toContain(
      "Synthetic feeling",
    );
  });
  it("includes family invites, supplies and the newer payment details", async () => {
    const data = await exportFor(ayesha);
    expect(data.format).toBe("CareAtHome personal data export, version 3");
    expect(data).toHaveProperty("mobile");
    expect(JSON.stringify(data.family_i_invited)).toContain("Omar Synthetic");
    expect(JSON.stringify(data.supplies_preferences)).toContain(
      "Synthetic gloves at home",
    );
    expect(JSON.stringify(data.supplies_used)).toContain(
      "Synthetic dressing kit",
    );
    const pro = await exportFor(sara);
    expect(JSON.stringify(pro.supplies_listed)).toContain(
      "Synthetic dressing kit",
    );
    expect(pro.commission_payments).toEqual([]);
    expect(JSON.stringify(pro)).not.toContain("gloves at home");
  });
  it("never includes another person's data or any secret", async () => {
    const text = JSON.stringify(await exportFor(ayesha));
    expect(text).not.toContain("Bilal");
    expect(text).not.toMatch(/password|code_hash|token_hash|object_path/);
  });
  it("gives a professional their work but not patients' health records or homes", async () => {
    const data = await exportFor(sara);
    expect(data.account.role).toBe("provider");
    expect((data.visits as unknown[]).length).toBe(1);
    const text = JSON.stringify(data);
    expect(text).not.toContain("House 7");
    expect(text).not.toContain("Synthetic blood pressure note");
    expect(text).not.toContain("Ayesha");
    expect(data.care_records).toBeUndefined();
  });
  it("is audited and limited to one download every five minutes", async () => {
    await exportFor(bilal);
    const audit = await db.query(
      "select 1 from public.audit_log where actor=$1 and action='data_export'",
      [bilal],
    );
    expect(audit.rows.length).toBe(1);
    await expect(call(bilal, "select public.my_data_export()")).rejects.toThrow(
      /wait a few minutes/,
    );
  });
  it("refuses anyone not signed in", async () => {
    await expect(
      call(null, "select public.my_data_export()"),
    ).rejects.toThrow();
  });
});
