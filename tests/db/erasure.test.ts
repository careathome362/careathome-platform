// Erasure requests (migration 047): close and ask for deletion; an administrator carries it out.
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
let sara: string;

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));

/** A fresh, verified sign-in session, as the sign-in service holds after password + email code. */
async function session(user: string) {
  const r = await db.query<{ id: string }>(
    `insert into public.identity_sessions(id,"expiresAt",token,"createdAt","updatedAt","userId","mfaVerified","emailOtpVerified","otpPolicyRequired")
     values(gen_random_uuid(),now()+interval '1 hour',gen_random_uuid()::text,now(),now(),$1,true,true,false) returning id`,
    [user],
  );
  return r.rows[0].id;
}
const closeAndAsk = async (user: string) =>
  db.query("select private.close_and_request_erasure($1)", [
    await session(user),
  ]);
const requestOf = async (user: string) =>
  (
    await db.query<{ id: string; status: string }>(
      "select id,status from private.erasure_requests where user_id=$1 order by requested_at desc limit 1",
      [user],
    )
  ).rows[0];

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  admin = await createAccount(db, "admin", "Admin");
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(48),
  });
});

describe("erasure requests", () => {
  it("closes the account and records a pending request", async () => {
    const ayesha = await createAccount(db, "patient", "Ayesha Khan");
    await closeAndAsk(ayesha);
    const active = await db.query<{ active: boolean }>(
      "select active from public.profiles where id=$1",
      [ayesha],
    );
    expect(active.rows[0].active).toBe(false);
    expect((await requestOf(ayesha)).status).toBe("Pending");
    const { rows } = await call(
      admin,
      "select * from public.admin_erasure_requests()",
    );
    expect(
      rows.some((r) => r.user_id === ayesha && r.status === "Pending"),
    ).toBe(true);
  });

  it("deletes personal details but keeps the visit and its care record", async () => {
    const zara = await createAccount(db, "patient", "Zara Malik");
    await db.query(
      "update public.patient_profiles set address='House 9, Synthetic Road',area='Peshawar',home_lat=34,home_lng=71 where id=$1",
      [zara],
    );
    await db.query(
      "insert into private.wellbeing_checkins(patient_id,day,score) values($1,current_date,3)",
      [zara],
    );
    await db.query(
      "insert into public.notifications(user_id,title,body,event_key) values($1,'Synthetic','Synthetic','erasure:1')",
      [zara],
    );
    const start = hoursFromNow(-30);
    const booking = await db.query<{ id: string }>(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
       values($1,$2,$3,$4,$5,$5,'House 9, Synthetic Road','Peshawar','Completed',350000,'PKR',gen_random_uuid(),now()) returning id`,
      [
        zara,
        service,
        sara,
        start.toISOString(),
        new Date(start.getTime() + 3600000).toISOString(),
      ],
    );
    await db.query(
      `insert into public.session_records(booking_id,patient_id,provider_id,service_id,visit_at,observations,author,author_name)
       values($1,$2,$3,$4,$5,'Synthetic record kept',$3,'Sara Ahmed')`,
      [booking.rows[0].id, zara, sara, service, start.toISOString()],
    );
    await closeAndAsk(zara);
    const req = await requestOf(zara);
    await call(admin, "select public.admin_complete_erasure($1)", [req.id]);

    const user = await db.query<{ name: string; email: string }>(
      "select name,email from public.identity_users where id=$1",
      [zara],
    );
    expect(user.rows[0].name).toBe("Deleted account");
    expect(user.rows[0].email).toMatch(/@deleted\.invalid$/);
    const home = await db.query<{ address: string; home_lat: number | null }>(
      "select address,home_lat from public.patient_profiles where id=$1",
      [zara],
    );
    expect(home.rows[0]).toEqual({ address: "", home_lat: null });
    for (const [table, column] of [
      ["private.wellbeing_checkins", "patient_id"],
      ["public.notifications", "user_id"],
      ["public.identity_accounts", '"userId"'],
    ])
      expect(
        (await db.query(`select 1 from ${table} where ${column}=$1`, [zara]))
          .rows.length,
      ).toBe(0);
    const kept = await db.query(
      "select 1 from public.session_records where patient_id=$1",
      [zara],
    );
    expect(kept.rows.length).toBe(1);
    expect((await requestOf(zara)).status).toBe("Completed");
    const audit = await db.query(
      "select 1 from public.audit_log where action='erasure_completed' and target=$1",
      [zara],
    );
    expect(audit.rows.length).toBe(1);
  });

  it("also removes family links and supply notes", async () => {
    const huma = await createAccount(db, "patient", "Huma Noor");
    const start = hoursFromNow(-40);
    const booking = await db.query<{ id: string }>(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at,supplies_note)
       values($1,$2,$3,$4,$5,$5,'House 3, Synthetic Lane','Peshawar','Completed',350000,'PKR',gen_random_uuid(),now(),'Synthetic note') returning id`,
      [
        huma,
        service,
        sara,
        start.toISOString(),
        new Date(start.getTime() + 3600000).toISOString(),
      ],
    );
    await db.query(
      `insert into private.visit_supplies(booking_id,provider_id,name,quantity,unit_price_minor,status,question)
       values($1,$2,'Synthetic kit',1,30000,'Questioned','Synthetic question')`,
      [booking.rows[0].id, sara],
    );
    await db.query(
      `insert into private.family_links(patient_id,email,name,level) values($1,'kin@example.test','Kin Synthetic','care')`,
      [huma],
    );
    await closeAndAsk(huma);
    await call(admin, "select public.admin_complete_erasure($1)", [
      (await requestOf(huma)).id,
    ]);
    expect(
      (
        await db.query(
          "select 1 from private.family_links where patient_id=$1",
          [huma],
        )
      ).rows,
    ).toHaveLength(0);
    const b = await db.query(
      "select supplies_note from public.bookings where id=$1",
      [booking.rows[0].id],
    );
    expect(b.rows[0]).toEqual({ supplies_note: null });
    const item = await db.query(
      "select name,question from private.visit_supplies where booking_id=$1",
      [booking.rows[0].id],
    );
    expect(item.rows[0]).toEqual({ name: "Synthetic kit", question: null });
  });

  it("returns a professional's document paths so the files are deleted too", async () => {
    const nadia = await verifiedProvider(db, {
      name: "Nadia Noor",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-2),
      availableTo: hoursFromNow(48),
    });
    const docs = await db.query<{ n: number }>(
      "select count(*)::int as n from public.credentials where provider_id=$1",
      [nadia],
    );
    await closeAndAsk(nadia);
    const { rows } = await call(
      admin,
      "select public.admin_complete_erasure($1) as paths",
      [(await requestOf(nadia)).id],
    );
    expect((rows[0].paths as string[]).length).toBe(docs.rows[0].n);
    const left = await db.query(
      "select 1 from public.provider_registration where provider_id=$1",
      [nadia],
    );
    expect(left.rows.length).toBe(0);
  });

  it("can be refused with a reason, and only by an administrator", async () => {
    const omar = await createAccount(db, "patient", "Omar Farooq");
    await closeAndAsk(omar);
    const req = await requestOf(omar);
    await expect(
      call(
        omar,
        "select public.admin_refuse_erasure($1,'Not mine to decide')",
        [req.id],
      ),
    ).rejects.toThrow();
    await expect(
      call(sara, "select public.admin_complete_erasure($1)", [req.id]),
    ).rejects.toThrow();
    await expect(
      call(admin, "select public.admin_refuse_erasure($1,'no')", [req.id]),
    ).rejects.toThrow(/reason/);
    await call(
      admin,
      "select public.admin_refuse_erasure($1,'Open payment dispute')",
      [req.id],
    );
    expect((await requestOf(omar)).status).toBe("Refused");
    await expect(
      call(admin, "select public.admin_complete_erasure($1)", [req.id]),
    ).rejects.toThrow(/not waiting/);
  });

  it("will not erase an account that is still open", async () => {
    const lina = await createAccount(db, "patient", "Lina Aziz");
    const r = await db.query<{ id: string }>(
      "insert into private.erasure_requests(user_id) values($1) returning id",
      [lina],
    );
    await expect(
      call(admin, "select public.admin_complete_erasure($1)", [r.rows[0].id]),
    ).rejects.toThrow(/closed first/);
  });
});
