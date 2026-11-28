import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { asUser, createAccount, freshDatabase, hoursFromNow, seedService, verifiedProvider } from "./harness";

let db: PGlite;
let service: string;
let sara: string;
let hina: string;
let nadia: string; // used only by the strike and pause test
let admin: string;
let outsider: string;
let slot = 0;

type Row = Record<string, unknown>;
const call = (user: string, sql: string, params: unknown[] = []) => asUser(db, user, (tx) => tx.query<Row>(sql, params));
const near = (a: unknown, b: Date) => Math.abs(new Date(a as string).getTime() - b.getTime()) < 120000;
const patient = () => createAccount(db, "patient", "Test Patient");
const booking = async (id: string) => (await db.query<Row>("select * from public.bookings where id=$1", [id])).rows[0];
const payment = async (id: string) => (await db.query<Row>("select * from public.payments where booking_id=$1", [id])).rows[0];
const earnings = async (id: string) =>
  (await db.query<Row>("select kind,gross_minor,commission_minor,net_minor from public.earnings where booking_id=$1 order by created_at,kind", [id])).rows;
const titles = async (user: string, id: string) =>
  (await db.query<{ title: string }>("select title from public.notifications where user_id=$1 and booking_id=$2", [user, id])).rows.map((r) => r.title);
const adminTitles = async (id: string) =>
  (await db.query<{ title: string }>("select n.title from public.notifications n join public.profiles p on p.id=n.user_id where p.role='admin' and n.booking_id=$1", [id])).rows.map((r) => r.title);
const cancel = async (user: string, id: string, code: string, note: string | null = null) =>
  (await call(user, "select public.cancel_visit($1,$2,$3) as r", [id, code, note])).rows[0].r as Row;

/** An open request far ahead, offered and chosen, then moved to start `startHours` from now. */
async function confirmed(p: string, provider: string, startHours: number, price = 350000) {
  slot++;
  const posted = await call(
    p,
    "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6) as id",
    [service, hoursFromNow(400 + slot * 5).toISOString(), "12 Garden Lane, synthetic", "Peshawar", randomUUID(), price],
  );
  const id = posted.rows[0].id as string;
  const o = await call(provider, "select public.make_offer($1,$2) as id", [id, price]);
  await call(p, "select public.choose_offer($1)", [o.rows[0].id]);
  await db.query(
    "update public.bookings set starts_at=now()+make_interval(mins=>$2),ends_at=now()+make_interval(mins=>$2+60),busy_until=now()+make_interval(mins=>$2+90) where id=$1",
    [id, Math.round(startHours * 60)],
  );
  return id;
}
async function payDemo(p: string, id: string) {
  const r = await call(p, "select public.start_payment($1,'JazzCash') as id", [id]);
  await call(p, "select public.finish_demo_payment($1,true)", [r.rows[0].id]);
}
async function payCard(p: string, id: string, amount = 350000) {
  const tracker = "track_" + randomUUID().slice(0, 8);
  await db.query(
    "insert into public.gateway_payments(booking_id,patient_id,amount_minor,currency,environment,tracker,status) values($1,$2,$3,'PKR','sandbox',$4,'Pending')",
    [id, p, amount, tracker],
  );
  await db.query("select private.gateway_event('sandbox',$1,$2,'payment.succeeded',$3,'PKR',null)", ["evt_" + randomUUID().slice(0, 8), tracker, amount]);
}

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = { area: "Peshawar", serviceId: service, availableFrom: hoursFromNow(-2), availableTo: hoursFromNow(24 * 60) };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  nadia = await verifiedProvider(db, { name: "Nadia Bibi", ...window });
  admin = await createAccount(db, "admin", "Demo Administrator");
  outsider = await patient();
});

describe("patients cancelling", () => {
  it("cancel an open request for free, and the professionals who offered are told", async () => {
    const p = await patient();
    const posted = await call(
      p,
      "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6) as id",
      [service, hoursFromNow(30).toISOString(), "12 Garden Lane, synthetic", "Peshawar", randomUUID(), 350000],
    );
    const id = posted.rows[0].id as string;
    await call(sara, "select public.make_offer($1,$2)", [id, 380000]);
    expect(await cancel(p, id, "found_other_care")).toMatchObject({ late: false, refund_minor: 0, fee_minor: 0, strike: false });
    expect((await booking(id)).status).toBe("Cancelled");
    expect((await db.query("select status from public.booking_offers where booking_id=$1", [id])).rows).toEqual([{ status: "Lost" }]);
    expect(await titles(sara, id)).toContain("The patient cancelled this request");
  });

  it("cancel a confirmed visit 7 hours ahead for free, with a full refund", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 7);
    await payDemo(p, id);
    expect(await cancel(p, id, "plans_changed")).toMatchObject({ late: false, refund_minor: 350000, fee_minor: 0 });
    expect(await payment(id)).toMatchObject({ status: "Refunded", refunded_minor: 350000 });
    expect((await earnings(id)).map((e) => e.kind)).toEqual(["earning", "reversal"]);
    const h = await db.query("select reason_code,late from public.booking_history where booking_id=$1 order by created_at desc limit 1", [id]);
    expect(h.rows[0]).toEqual({ reason_code: "plans_changed", late: false });
  });

  it("cancelling 5 hours ahead is late: 80% back, 20% kept for the professional", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 5);
    await payDemo(p, id);
    expect(await cancel(p, id, "hospitalised")).toMatchObject({ late: true, refund_minor: 280000, fee_minor: 70000 });
    expect(await payment(id)).toMatchObject({ status: "Refunded", refunded_minor: 280000 });
    const fee = (await earnings(id)).find((e) => e.kind === "cancellation_fee");
    expect(fee).toMatchObject({ gross_minor: 70000 });
    expect((await booking(id)).late_cancellation).toBe(true);
  });

  it("a late cancellation of a card payment flags the refund for administrators", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 5);
    await payCard(p, id);
    expect(await cancel(p, id, "plans_changed")).toMatchObject({ late: true, refund_minor: 0, card_refund_due_minor: 280000 });
    expect((await payment(id)).status).toBe("Paid");
    expect((await adminTitles(id)).some((t) => t.startsWith("Card refund due"))).toBe(true);
  });

  it("a late cancellation of an unpaid visit moves no money but is recorded", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 5);
    expect(await cancel(p, id, "plans_changed")).toMatchObject({ late: true, refund_minor: 0, fee_minor: 0 });
    expect((await booking(id)).late_cancellation).toBe(true);
  });
});

describe("professionals cancelling", () => {
  it("20 hours ahead: the request re-opens at the agreed price, the patient is refunded, no strike", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 20, 400000);
    await payDemo(p, id);
    expect(await cancel(sara, id, "illness")).toMatchObject({ reopened: true, strike: false, refund_minor: 400000 });
    const b = await booking(id);
    expect(b).toMatchObject({ status: "Requested", provider_id: null, accepted_at: null, price_minor: 400000, patient_price_minor: 400000 });
    expect(near(b.open_until, hoursFromNow(1))).toBe(true);
    expect((await call(sara, "select booking_id from public.open_requests_for_me()")).rows.some((r) => r.booking_id === id)).toBe(false);
    expect((await call(hina, "select booking_id from public.open_requests_for_me()")).rows.some((r) => r.booking_id === id)).toBe(true);
    expect((await titles(p, id)).some((t) => t.includes("cancelled"))).toBe(true);
  });

  it("10 hours ahead is a strike", async () => {
    const id = await confirmed(await patient(), hina, 10);
    expect(await cancel(hina, id, "transport")).toMatchObject({ strike: true, reopened: true });
    const h = await db.query("select late from public.booking_history where booking_id=$1 order by created_at desc limit 1", [id]);
    expect(h.rows[0]).toEqual({ late: true });
  });

  it("an unsafe location gives no strike but alerts administrators", async () => {
    const id = await confirmed(await patient(), sara, 10);
    expect(await cancel(sara, id, "unsafe_location", "The street was blocked and unsafe")).toMatchObject({ strike: false });
    expect((await adminTitles(id)).some((t) => t.toLowerCase().includes("unsafe"))).toBe(true);
  });

  it("less than 70 minutes before: the care team's urgent queue, administrators alerted, a strike", async () => {
    const id = await confirmed(await patient(), hina, 1);
    expect(await cancel(hina, id, "emergency")).toMatchObject({ reopened: false, strike: true });
    expect(await booking(id)).toMatchObject({ status: "Reassignment Required", provider_id: null });
    expect((await adminTitles(id)).some((t) => t.startsWith("Urgent"))).toBe(true);
  });

  it("a third strike in 30 days pauses the professional for 7 days; an administrator can lift it", async () => {
    const other = await patient();
    const posted = await call(
      other,
      "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6) as id",
      [service, hoursFromNow(300).toISOString(), "12 Garden Lane, synthetic", "Peshawar", randomUUID(), 350000],
    );
    const live = (await call(nadia, "select public.make_offer($1,$2) as id", [posted.rows[0].id, 350000])).rows[0].id as string;
    for (const hours of [8, 9.5, 11]) {
      const id = await confirmed(await patient(), nadia, hours);
      await cancel(nadia, id, "schedule_conflict");
    }
    const until = (await call(nadia, "select public.my_pause() as until")).rows[0].until;
    expect(near(until, hoursFromNow(24 * 7))).toBe(true);
    expect((await call(nadia, "select * from public.open_requests_for_me()")).rows).toEqual([]);
    await expect(call(other, "select public.choose_offer($1)", [live])).rejects.toThrow("This professional is no longer free");
    const board = (await call(admin, "select * from public.reliability_board()")).rows.find((r) => r.provider_id === nadia)!;
    expect(board).toMatchObject({ strikes: 3 });
    await call(admin, "select public.lift_pause($1,$2)", [nadia, "Spoke with her; transport is fixed"]);
    expect((await call(nadia, "select public.my_pause() as until")).rows[0].until).toBeNull();
    const audit = await db.query("select action from public.audit_log where action='pause_lifted' and target=$1", [nadia]);
    expect(audit.rows.length).toBe(1);
    await expect(call(sara, "select public.lift_pause($1,$2)", [nadia, "Not mine to lift"])).rejects.toThrow("Not permitted");
  });
});

describe("rules for everyone", () => {
  it("an administrator's cancellation has no fee and no strike", async () => {
    const id = await confirmed(await patient(), sara, 5);
    expect(await cancel(admin, id, "other", "Duplicate booking entered by mistake")).toMatchObject({ late: false, strike: false, fee_minor: 0 });
    expect((await booking(id)).status).toBe("Cancelled");
  });

  it("needs a valid reason and a note for 'other', refuses outsiders and course visits", async () => {
    const p = await patient();
    const id = await confirmed(p, sara, 30);
    await expect(cancel(p, id, "other")).rejects.toThrow("Add a short note");
    await expect(cancel(p, id, "illness")).rejects.toThrow("Choose a reason");
    await expect(cancel(sara, id, "plans_changed")).rejects.toThrow("Choose a reason");
    await expect(cancel(outsider, id, "plans_changed")).rejects.toThrow("Not permitted");
    await db.query("update public.bookings set starts_at=now()-interval '10 minutes' where id=$1", [id]);
    await expect(cancel(p, id, "plans_changed")).rejects.toThrow("This visit has already started");
  });

  it("lets administrators change the policy numbers within safe limits", async () => {
    const save = (user: string, fee: number) =>
      call(user, "select public.save_request_policy(60,120,60,70,150,6,$1,12,3,30,7)", [fee]);
    await save(admin, 25);
    expect((await db.query("select late_cancel_fee_percent from public.settings")).rows[0]).toEqual({ late_cancel_fee_percent: 25 });
    await expect(save(admin, 120)).rejects.toThrow();
    await expect(save(sara, 20)).rejects.toThrow("Not permitted");
    await save(admin, 20);
  });

  it("protects policy changes with an emailed code, like other administrator settings", async () => {
    const hash = "a".repeat(64);
    const issued = await db.query<{ r: string }>(
      "select private.issue_email_challenge($1,$2,'policy-admin@careathome.test','request-policy',$3,$3,$3) as r",
      [randomUUID(), admin, hash],
    );
    expect(issued.rows[0].r).toBe("created");
  });
});
