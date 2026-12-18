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
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
let slot = 0;
/** A confirmed visit with the professional (Sara by default), optionally moved to start `startHours` from now. */
async function visit(
  opts: { provider?: string; patient?: string; startHours?: number } = {},
) {
  slot++;
  const provider = opts.provider ?? sara;
  const r = await call(
    opts.patient ?? ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
    [
      service,
      hoursFromNow(24 * 5 + slot * 3).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  const id = r.rows[0].id as string;
  await call(provider, "select public.accept_booking($1)", [id]);
  if (opts.startHours !== undefined)
    await db.query(
      "update public.bookings set starts_at=now()+make_interval(mins=>$2),ends_at=now()+make_interval(mins=>$2+60),busy_until=now()+make_interval(mins=>$2+90) where id=$1",
      [id, Math.round(opts.startHours * 60)],
    );
  return id;
}
const pay = async (booking: string, approve = true, user = ayesha) => {
  const r = await call(
    user,
    "select public.start_payment($1,'JazzCash') as id",
    [booking],
  );
  await call(user, "select public.finish_demo_payment($1,$2)", [
    r.rows[0].id,
    approve,
  ]);
  return r.rows[0].id as string;
};
const payment = async (booking: string) =>
  (
    await db.query("select * from public.payments where booking_id=$1", [
      booking,
    ])
  ).rows[0] as Record<string, unknown>;
const entries = async (booking: string) =>
  (
    await db.query<Record<string, unknown>>(
      "select kind,gross_minor,commission_minor,net_minor,held_by,payout_id from public.earnings where booking_id=$1 order by created_at",
      [booking],
    )
  ).rows;
const titles = async (user: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1",
      [user],
    )
  ).rows.map((r) => r.title);
const balance = async (provider: string) =>
  Number(
    (
      await call(
        admin,
        "select owed_minor from public.payout_balances() where provider_id=$1",
        [provider],
      )
    ).rows[0]?.owed_minor ?? 0,
  );

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-30),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

/** A raise needs a week's notice: schedule it as an admin would, then let the week pass. */
async function raiseNow(percent: number) {
  await call(
    admin,
    "select public.schedule_commission($1, now() + interval '8 days', 'Covers support costs')",
    [percent],
  );
  await db.query(
    "update private.commission_rates set starts_at=clock_timestamp() where cancelled_at is null and starts_at>now()",
  );
}

describe("commission", () => {
  it("starts at 0%, is copied when a visit is booked, and changes only new bookings", async () => {
    const before = await visit();
    expect(
      Number(
        (
          await db.query<{ commission_percent: string }>(
            "select commission_percent from public.bookings where id=$1",
            [before],
          )
        ).rows[0].commission_percent,
      ),
    ).toBe(0);
    await expect(
      call(sara, "select public.set_commission(10)"),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(admin, "select public.set_commission(60)"),
    ).rejects.toThrow("Choose a commission from 0 to 50%");
    await expect(
      call(admin, "select public.set_commission(10)"),
    ).rejects.toThrow("A higher commission needs at least 7 days notice");
    await raiseNow(10);
    const after = await visit();
    const rows = await db.query<{ id: string; commission_percent: string }>(
      "select id,commission_percent from public.bookings where id=any($1)",
      [[before, after]],
    );
    expect(
      Number(rows.rows.find((r) => r.id === before)!.commission_percent),
    ).toBe(0);
    expect(
      Number(rows.rows.find((r) => r.id === after)!.commission_percent),
    ).toBe(10);
    await call(admin, "select public.set_commission(0)");
  });
});

describe("paying online (demo checkout)", () => {
  it("only the patient pays a confirmed visit, once, with a numbered receipt and an earning held by CareAtHome", async () => {
    const id = await visit();
    await expect(
      call(bilal, "select public.start_payment($1,'Card')", [id]),
    ).rejects.toThrow("Not permitted");
    await pay(id);
    const p = await payment(id);
    expect(p).toMatchObject({
      status: "Paid",
      method: "JazzCash",
      environment: "demo",
    });
    expect(String(p.receipt_number)).toMatch(/^CAH-\d{4}-\d{6}$/);
    expect(await entries(id)).toEqual([
      {
        kind: "earning",
        gross_minor: 350000,
        commission_minor: 0,
        net_minor: 350000,
        held_by: "careathome",
        payout_id: null,
      },
    ]);
    expect(await titles(ayesha)).toContain(
      `Payment received · receipt ${p.receipt_number}`,
    );
    expect(await titles(sara)).toContain(
      "Payment recorded for your visit: Rs 3,500",
    );
    await expect(
      call(ayesha, "select public.start_payment($1,'Card')", [id]),
    ).rejects.toThrow("This visit is already paid");
  });
  it("refuses unconfirmed visits, and a declined payment can be retried", async () => {
    const r = await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(24 * 9).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    );
    await expect(
      call(ayesha, "select public.start_payment($1,'Card')", [r.rows[0].id]),
    ).rejects.toThrow("Payment opens once the visit is confirmed");
    const id = await visit();
    await pay(id, false);
    expect((await payment(id)).status).toBe("Failed");
    expect(await entries(id)).toEqual([]);
    await pay(id, true);
    expect((await payment(id)).status).toBe("Paid");
    expect((await entries(id)).length).toBe(1);
  });
  it("a demo checkout cannot confirm a real payment, and a second approval changes nothing", async () => {
    const id = await visit();
    const p = await call(
      ayesha,
      "select public.start_payment($1,'Easypaisa') as id",
      [id],
    );
    await db.query(
      "update public.payments set environment='live' where id=$1",
      [p.rows[0].id],
    );
    await expect(
      call(ayesha, "select public.finish_demo_payment($1,true)", [
        p.rows[0].id,
      ]),
    ).rejects.toThrow("Not permitted");
    await db.query(
      "update public.payments set environment='demo' where id=$1",
      [p.rows[0].id],
    );
    await call(ayesha, "select public.finish_demo_payment($1,true)", [
      p.rows[0].id,
    ]);
    await call(ayesha, "select public.finish_demo_payment($1,true)", [
      p.rows[0].id,
    ]);
    expect((await entries(id)).length).toBe(1);
  });
});

describe("cash", () => {
  it("only the visit's professional records it, after the visit starts, held by the professional", async () => {
    const id = await visit({ startHours: 0.2 });
    await expect(
      call(sara, "select public.record_cash($1)", [id]),
    ).rejects.toThrow("Record cash after the visit starts");
    await call(sara, "select public.start_visit($1)", [id]);
    await expect(
      call(hina, "select public.record_cash($1)", [id]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(ayesha, "select public.record_cash($1)", [id]),
    ).rejects.toThrow("Not permitted");
    await call(ayesha, "select public.start_payment($1,'Card')", [id]); // an unfinished online attempt
    await call(sara, "select public.record_cash($1)", [id]);
    expect(await payment(id)).toMatchObject({
      status: "Paid",
      method: "Cash",
      environment: "offline",
      collected_by: sara,
    });
    expect((await entries(id))[0]).toMatchObject({
      held_by: "professional",
      net_minor: 350000,
    });
    await expect(
      call(sara, "select public.record_cash($1)", [id]),
    ).rejects.toThrow("This visit is already paid");
    const seen = await call(
      sara,
      "select status from public.payments where booking_id=$1",
      [id],
    );
    expect(seen.rows).toEqual([{ status: "Paid" }]);
  });
});

describe("payouts", () => {
  it("settle what CareAtHome holds minus commission on cash, and need a payout account", async () => {
    const nadia = await verifiedProvider(db, {
      name: "Nadia Iqbal",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-30),
      availableTo: hoursFromNow(24 * 60),
    });
    await raiseNow(10);
    const online = await visit({ provider: nadia });
    const cash = await visit({ provider: nadia, startHours: -6 });
    await call(admin, "select public.set_commission(0)");
    await pay(online);
    await call(nadia, "select public.start_visit($1)", [cash]);
    await call(nadia, "select public.record_cash($1)", [cash]);
    expect((await entries(online))[0]).toMatchObject({
      commission_minor: 35000,
      net_minor: 315000,
      held_by: "careathome",
    });
    expect((await entries(cash))[0]).toMatchObject({
      commission_minor: 35000,
      held_by: "professional",
    });
    expect(await balance(nadia)).toBe(315000 - 35000);
    await expect(
      call(admin, "select public.record_payout($1,$2)", [nadia, "TXN-0001"]),
    ).rejects.toThrow("The professional has not added a payout account");
    await expect(
      call(
        nadia,
        "select public.save_payout_account('Bank transfer','Nadia Iqbal','PK12')",
      ),
    ).rejects.toThrow("Check the payout account details");
    await call(
      nadia,
      "select public.save_payout_account('Bank transfer','Nadia Iqbal','PK36 SCBL 0000 0011 2345 6702')",
    );
    await call(admin, "select public.record_payout($1,$2)", [
      nadia,
      "TXN-0001",
    ]);
    const out = await db.query(
      "select amount_minor,method,reference from public.payouts where provider_id=$1",
      [nadia],
    );
    expect(out.rows).toEqual([
      { amount_minor: 280000, method: "Bank transfer", reference: "TXN-0001" },
    ]);
    expect(await balance(nadia)).toBe(0);
    await expect(
      call(admin, "select public.record_payout($1,$2)", [nadia, "TXN-0002"]),
    ).rejects.toThrow("Nothing is owed to this professional");
    expect(await titles(nadia)).toContain(
      "Payout sent: Rs 2,800 · reference TXN-0001",
    );
    // A refund after payout is carried into the next payout as money owed back.
    const paid = await payment(online);
    await expect(
      call(admin, "select public.refund_payment($1,$2)", [paid.id, ""]),
    ).rejects.toThrow("Reason is required");
    await call(admin, "select public.refund_payment($1,$2)", [
      paid.id,
      "Visit cancelled by the care team",
    ]);
    expect((await payment(online)).status).toBe("Refunded");
    expect((await entries(online)).map((e) => [e.kind, e.net_minor])).toEqual([
      ["earning", 315000],
      ["reversal", -315000],
    ]);
    expect(await balance(nadia)).toBe(-315000);
    expect(await titles(ayesha)).toContain(
      `Your payment was refunded · receipt ${paid.receipt_number}`,
    );
  });
});

describe("privacy", () => {
  it("professionals see only their own earnings and payouts; payout accounts stay private", async () => {
    const id = await visit({ provider: hina });
    await pay(id);
    const mine = await call(hina, "select provider_id from public.earnings");
    expect(mine.rows.every((r) => r.provider_id === hina)).toBe(true);
    expect((await call(ayesha, "select * from public.earnings")).rows).toEqual(
      [],
    );
    expect((await call(ayesha, "select * from public.payouts")).rows).toEqual(
      [],
    );
    await call(
      hina,
      "select public.save_payout_account('JazzCash','Hina Malik','0300 1234567')",
    );
    expect(
      (await call(hina, "select * from public.my_payout_account()")).rows[0],
    ).toEqual({
      method: "JazzCash",
      account_title: "Hina Malik",
      account_masked: "•••••••4567",
    });
    const full = await call(
      admin,
      "select account_number from public.payout_account_for($1)",
      [hina],
    );
    expect(full.rows[0]).toEqual({ account_number: "03001234567" });
    expect(
      (
        await db.query(
          "select id from public.audit_log where action='payout_account_viewed' and target=$1",
          [hina],
        )
      ).rows.length,
    ).toBe(1);
    await expect(
      call(sara, "select * from public.payout_account_for($1)", [hina]),
    ).rejects.toThrow("Not permitted");
    await expect(
      call(hina, "select * from public.payout_accounts"),
    ).rejects.toThrow();
  });
});

describe("compatibility", () => {
  it("the old simulation call writes the ledger too", async () => {
    const id = await visit();
    await call(ayesha, "select public.simulate_payment($1,'Paid')", [id]);
    expect((await payment(id)).status).toBe("Paid");
    expect((await entries(id)).length).toBe(1);
  });
  it("the old simulation call tells no one but the visit's patient about its payment", async () => {
    const id = await visit();
    const paid = (
      await call(ayesha, "select public.simulate_payment($1,'Paid') as id", [
        id,
      ])
    ).rows[0].id;
    // A retry by the patient returns the same payment.
    expect(
      (
        await call(ayesha, "select public.simulate_payment($1,'Paid') as id", [
          id,
        ])
      ).rows[0].id,
    ).toBe(paid);
    // Another patient, the professional and an administrator learn nothing, paid or not.
    for (const user of [bilal, sara, admin])
      await expect(
        call(user, "select public.simulate_payment($1,'Paid')", [id]),
      ).rejects.toThrow("Not permitted");
    const unpaid = await visit();
    await expect(
      call(bilal, "select public.simulate_payment($1,'Paid')", [unpaid]),
    ).rejects.toThrow("Not permitted");
  });
  it("a Safepay card confirmation records the payment and the earning", async () => {
    const id = await visit();
    await db.query(
      "insert into public.gateway_payments(booking_id,patient_id,amount_minor,currency,environment,tracker,status) values($1,$2,350000,'PKR','sandbox','track_0001','Pending')",
      [id, ayesha],
    );
    await db.query(
      "select private.gateway_event('sandbox','evt_00000001','track_0001','payment.succeeded',350000,'PKR',null)",
    );
    expect(await payment(id)).toMatchObject({
      status: "Paid",
      method: "Card",
      environment: "sandbox",
    });
    expect((await entries(id)).length).toBe(1);
    await expect(
      call(admin, "select public.refund_payment($1,$2)", [
        (await payment(id)).id,
        "Duplicate",
      ]),
    ).rejects.toThrow("Refund card payments in the Safepay dashboard");
  });
});
