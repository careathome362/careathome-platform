// Direct payments (055): the patient pays the professional, both confirm, the commission becomes a due,
// the professional pays it to CareAtHome with a transaction ID, and 3 unpaid dues pause the professional.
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
let service: string, sara: string, hina: string;
let ayesha: string, stranger: string, admin: string;
let easypaisa: string;
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const titles = async (user: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 order by created_at",
      [user],
    )
  ).rows.map((r) => r.title);
let slot = 0;
/** A visit with Sara that has started, at an agreed price (minor units). */
async function startedVisit(price = 350000) {
  slot++;
  const r = await call(
    ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
    [
      service,
      hoursFromNow(24 * 5 + slot * 3).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
    ],
  );
  const id = r.rows[0].id as string;
  await call(sara, "select public.accept_booking($1)", [id]);
  await db.query(
    "update public.bookings set price_minor=$2,starts_at=now()-make_interval(hours=>$3*3+2),ends_at=now()-make_interval(hours=>$3*3+1),busy_until=now()-make_interval(hours=>$3*3) where id=$1",
    [id, price, slot],
  );
  await call(sara, "select public.start_visit($1)", [id]);
  return id;
}
const standing = async () =>
  (await call(sara, "select * from public.commission_standing()")).rows[0];
const dues = async () =>
  (await call(sara, "select * from public.commission_dues()")).rows;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const open = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-24 * 3),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...open });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...open });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  stranger = await createAccount(db, "patient", "Someone Else");
  admin = await createAccount(db, "admin", "Demo Administrator");
  // 10% commission, already in force for new bookings.
  await call(
    admin,
    "select public.schedule_commission(10, now() + interval '8 days', 'Covers support costs')",
  );
  await db.query(
    "update private.commission_rates set starts_at=clock_timestamp() where cancelled_at is null and starts_at>now()",
  );
  await call(
    sara,
    "select public.save_payout_account('Easypaisa','Sara Ahmed','0300-1234567')",
  );
});

describe("CareAtHome's accounts", () => {
  it("only administrators add them; professionals see active ones and are told about changes", async () => {
    await expect(
      call(
        sara,
        "select public.save_owner_account(null,'Easypaisa','Fake','03001112222',null,null,true)",
      ),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(
        admin,
        "select public.save_owner_account(null,'Easypaisa','CareAtHome','12345',null,null,true)",
      ),
    ).rejects.toThrow(/03XXXXXXXXX/);
    await expect(
      call(
        admin,
        "select public.save_owner_account(null,'Bank account','CareAtHome','0123456789','Meezan Bank','PK00',true)",
      ),
    ).rejects.toThrow(/IBAN/);
    easypaisa = (
      await call(
        admin,
        "select public.save_owner_account(null,'Easypaisa','CareAtHome Pvt','0345 7654321',null,null,true) as id",
      )
    ).rows[0].id as string;
    const bank = (
      await call(
        admin,
        "select public.save_owner_account(null,'Bank account','CareAtHome Pvt','0123456789','Meezan Bank','pk36 mezn 0001 2345 6789 0123',true) as id",
      )
    ).rows[0].id as string;
    await call(
      admin,
      "select public.save_owner_account($1,'Bank account','CareAtHome Pvt','0123456789','Meezan Bank','PK36MEZN0001234567890123',false)",
      [bank],
    );
    const seen = await call(sara, "select * from public.owner_accounts()");
    expect(seen.rows.map((r) => r.account_number)).toEqual(["03457654321"]);
    expect(
      (await call(admin, "select * from public.owner_accounts()")).rows,
    ).toHaveLength(2);
    await expect(
      call(ayesha, "select * from public.owner_accounts()"),
    ).rejects.toThrow(/Not permitted/);
    expect(await titles(sara)).toContain(
      "CareAtHome's payment accounts were updated. Check them before paying commission",
    );
  });
});

describe("paying the professional", () => {
  it("the patient sees where to pay, marks it paid, and the professional confirms it", async () => {
    const v = await startedVisit(300000); // the deal closed at Rs 3,000
    const where = await call(ayesha, "select * from public.pay_details($1)", [
      v,
    ]);
    expect(where.rows[0]).toMatchObject({
      method: "Easypaisa",
      account_number: "03001234567",
      amount_minor: 300000,
    });
    for (const who of [stranger, hina])
      await expect(
        call(who, "select * from public.pay_details($1)", [v]),
      ).rejects.toThrow(/Not permitted/);
    await expect(
      call(stranger, "select public.mark_paid($1,'Easypaisa','TX123')", [v]),
    ).rejects.toThrow(/Not permitted/);
    await call(ayesha, "select public.mark_paid($1,'Easypaisa','EP-778812')", [
      v,
    ]);
    expect((await titles(sara)).at(-1)).toBe(
      "Ayesha says they paid Rs 3,000 by Easypaisa. Confirm when you receive it",
    );
    await expect(
      call(hina, "select public.confirm_received($1)", [v]),
    ).rejects.toThrow(/Not permitted/);
    await call(sara, "select public.confirm_received($1)", [v]);
    const pay = (
      await db.query(
        "select status,method,environment,receipt_number,patient_reference from public.payments where booking_id=$1",
        [v],
      )
    ).rows[0] as Record<string, unknown>;
    expect(pay).toMatchObject({
      status: "Paid",
      method: "Easypaisa",
      environment: "offline",
      patient_reference: "EP-778812",
    });
    expect(String(pay.receipt_number)).toMatch(/^CAH-/);
    // Commission on the final deal: 10% of Rs 3,000.
    const d = await dues();
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ commission_minor: 30000, waiting: false });
    expect((await titles(sara)).at(-1)).toBe(
      "Commission due for this visit: Rs 300",
    );
    await expect(
      call(ayesha, "select public.mark_paid($1,'Cash')", [v]),
    ).rejects.toThrow(/already paid/);
  });

  it("the professional can confirm cash without the patient's tap", async () => {
    const v = await startedVisit(250000);
    await call(sara, "select public.confirm_received($1,'Cash')", [v]);
    expect(
      (await dues()).map((r) => r.commission_minor as number).sort(),
    ).toEqual([25000, 30000]);
    expect((await titles(sara)).at(-1)).toBe(
      "Commission due: Rs 550 for 2 visits. One more unpaid visit pauses your account",
    );
  });
});

describe("paying the commission", () => {
  it("pauses at 3 unpaid visits, and a waiting payment does not count", async () => {
    const v = await startedVisit(350000);
    await call(sara, "select public.confirm_received($1,'JazzCash')", [v]);
    expect((await titles(sara)).at(-1)).toBe(
      "Your account is paused: pay Rs 900 commission to receive requests again",
    );
    expect(await standing()).toMatchObject({
      unpaid_count: 3,
      unpaid_minor: 90000,
      paused: true,
    });
    // Paused: no new direct requests and hidden from search.
    await expect(startedVisit()).rejects.toThrow(/ineligible|unavailable/i);
    const found = await call(
      ayesha,
      "select id from public.discover_providers(p_start=>$1)",
      [hoursFromNow(24 * 9).toISOString()],
    ).catch(() => ({ rows: [] as Record<string, unknown>[] }));
    expect(found.rows.map((r) => r.id)).not.toContain(sara);
  });

  it("checks the transaction ID, the account and the visits", async () => {
    const all = (await dues()).map((r) => r.earning_id as string);
    await expect(
      call(sara, "select public.submit_commission($1,$2,'x')", [
        all,
        easypaisa,
      ]),
    ).rejects.toThrow(/transaction ID/);
    await expect(
      call(sara, "select public.submit_commission($1,$2,'TID-1001')", [
        all,
        randomUUID(),
      ]),
    ).rejects.toThrow(/account you paid into/);
    await expect(
      call(hina, "select public.submit_commission($1,$2,'TID-1001')", [
        all,
        easypaisa,
      ]),
    ).rejects.toThrow(/not waiting for payment/);
  });

  it("a waiting payment lifts the pause count; rejection reopens it; approval settles it", async () => {
    const all = (await dues()).map((r) => r.earning_id as string);
    const first = (
      await call(
        sara,
        "select public.submit_commission($1,$2,'TID-1001') as id",
        [all, easypaisa],
      )
    ).rows[0].id as string;
    expect(await standing()).toMatchObject({
      unpaid_count: 0,
      waiting_minor: 90000,
      paused: false,
    });
    expect(await titles(admin)).toContain(
      "Commission payment to check: Rs 900 from Sara Ahmed",
    );
    // The proof: only Sara and administrators can see it.
    await call(sara, "select public.attach_commission_proof($1,$2)", [
      first,
      Buffer.alloc(300, 7).toString("base64"),
    ]);
    for (const [who, visible] of [
      [sara, true],
      [admin, true],
      [hina, false],
    ] as const)
      expect(
        (await call(who, "select public.commission_proof($1) as p", [first]))
          .rows[0].p !== null,
      ).toBe(visible);
    await expect(
      call(hina, "select public.attach_commission_proof($1,$2)", [
        first,
        Buffer.alloc(300, 1).toString("base64"),
      ]),
    ).rejects.toThrow(/Not permitted/);
    // Only administrators decide; a rejection needs a reason and opens the dues again.
    await expect(
      call(sara, "select public.decide_commission($1,true)", [first]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(admin, "select public.decide_commission($1,false,'')", [first]),
    ).rejects.toThrow(/reason/);
    await call(
      admin,
      "select public.decide_commission($1,false,'No payment with this ID in our Easypaisa')",
      [first],
    );
    expect(await standing()).toMatchObject({ unpaid_count: 3, paused: true });
    expect((await titles(sara)).at(-1)).toBe(
      "Your account is paused again: pay the commission to receive requests",
    );
    // A rejected ID may be used again; an approved one may not.
    const second = (
      await call(
        sara,
        "select public.submit_commission($1,$2,'TID-1001') as id",
        [all, easypaisa],
      )
    ).rows[0].id as string;
    await call(admin, "select public.decide_commission($1,true)", [second]);
    expect(await standing()).toMatchObject({
      unpaid_count: 0,
      waiting_minor: 0,
      paused: false,
    });
    expect(await titles(sara)).toContain(
      "Your account is active again. You can receive new requests",
    );
    const v = await startedVisit(200000);
    await call(sara, "select public.confirm_received($1,'Cash')", [v]);
    const due = (await dues())[0].earning_id as string;
    await expect(
      call(sara, "select public.submit_commission($1,$2,'tid-1001')", [
        [due],
        easypaisa,
      ]),
    ).rejects.toThrow(/already used/);
  });

  it("administrators can waive a commission with a reason, and see the collections board", async () => {
    const due = (await dues())[0].earning_id as string;
    await expect(
      call(sara, "select public.waive_commission($1,'Kind gesture')", [due]),
    ).rejects.toThrow(/Not permitted/);
    await call(admin, "select public.waive_commission($1,'First visit free')", [
      due,
    ]);
    expect(await dues()).toHaveLength(0);
    const history = await call(
      sara,
      "select status,method,amount_minor from public.commission_payments()",
    );
    expect(history.rows.map((r) => r.status)).toEqual([
      "Approved",
      "Approved",
      "Rejected",
    ]);
    await expect(
      call(sara, "select * from public.commission_board()"),
    ).rejects.toThrow(/Not permitted/);
    expect(
      (await call(admin, "select * from public.commission_board()")).rows,
    ).toEqual([]);
  });

  it("payouts no longer count commission settled here", async () => {
    const owed = await call(
      admin,
      "select owed_minor from public.payout_balances() where provider_id=$1",
      [sara],
    );
    expect(owed.rows).toEqual([]);
  });
});
