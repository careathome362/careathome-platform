// Supplies used in a visit (056): a direct deal between patient and professional, with no commission.
// The professional lists items, the patient approves or questions them, and one bill covers visit + items.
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
async function booked() {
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
  return r.rows[0].id as string;
}
async function startedVisit(price = 250000) {
  const id = await booked();
  await call(sara, "select public.accept_booking($1)", [id]);
  await db.query(
    "update public.bookings set price_minor=$2,starts_at=now()-make_interval(hours=>$3*3+2),ends_at=now()-make_interval(hours=>$3*3+1),busy_until=now()-make_interval(hours=>$3*3) where id=$1",
    [id, price, slot],
  );
  await call(sara, "select public.start_visit($1)", [id]);
  return id;
}
const items = async (user: string, id: string) =>
  (await call(user, "select * from public.visit_supplies($1)", [id])).rows;
const guide = async (name: string) =>
  (
    await db.query<{ id: string }>(
      "select id from private.supply_guide where name=$1",
      [name],
    )
  ).rows[0].id;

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
  await call(
    admin,
    "select public.schedule_commission(10, now() + interval '8 days', 'Covers support costs')",
  );
  await db.query(
    "update private.commission_rates set starts_at=clock_timestamp() where cancelled_at is null and starts_at>now()",
  );
});

describe("before the visit", () => {
  it("the patient says they have supplies and the professional gives an estimate", async () => {
    const id = await booked();
    await call(ayesha, "select public.set_supplies_preference($1,true,$2)", [
      id,
      "Dressing kit and gloves at home",
    ]);
    const req = (
      await call(sara, "select * from public.provider_requests($1)", [id])
    ).rows[0];
    expect(req.own_supplies).toBe(true);
    expect(req.supplies_note).toBe("Dressing kit and gloves at home");
    await expect(
      call(stranger, "select public.set_supplies_preference($1,true,null)", [
        id,
      ]),
    ).rejects.toThrow("Not permitted");
    await call(sara, "select public.accept_visit($1,50000)", [id]);
    const b = (
      await db.query(
        "select supplies_estimate_minor from public.bookings where id=$1",
        [id],
      )
    ).rows[0] as { supplies_estimate_minor: number };
    expect(b.supplies_estimate_minor).toBe(50000);
    expect(await titles(ayesha)).toContain(
      "Sara expects supplies of about Rs 500 for this visit",
    );
    await expect(
      call(hina, "select public.set_supplies_estimate($1,20000)", [id]),
    ).rejects.toThrow("Not permitted");
  });
});

describe("items used and one bill", () => {
  it("the patient approves by paying; commission is on the visit price only", async () => {
    const id = await startedVisit(250000);
    await expect(
      call(hina, "select public.add_supply($1,'Gloves',1,5000)", [id]),
    ).rejects.toThrow("Not permitted");
    await call(sara, "select public.add_supply($1,'',1,30000,$2)", [
      id,
      await guide("Dressing kit"),
    ]);
    await call(sara, "select public.add_supply($1,'Adult diaper',3,10000)", [
      id,
    ]);
    await expect(
      call(sara, "select public.add_supply($1,'Panadol tablets',1,5000)", [id]),
    ).rejects.toThrow("Medicines are not sold");
    const list = await items(ayesha, id);
    expect(list.map((i) => [i.name, i.total_minor, i.status])).toEqual([
      ["Dressing kit", 30000, "Pending"],
      ["Adult diaper", 30000, "Pending"],
    ]);
    expect(await titles(ayesha)).toContain(
      "Sara added items used in your visit. Check and approve them",
    );
    await expect(items(stranger, id)).rejects.toThrow("Not permitted");
    const pay = (
      await call(ayesha, "select * from public.pay_details($1)", [id])
    ).rows[0];
    expect([pay.visit_minor, pay.supplies_minor, pay.amount_minor]).toEqual([
      250000, 60000, 310000,
    ]);
    // The professional can't confirm until the patient has approved (or they were agreed in person).
    await expect(
      call(sara, "select public.confirm_received($1,'Cash')", [id]),
    ).rejects.toThrow("Ask the patient to approve");
    await call(ayesha, "select public.mark_paid($1,'JazzCash','TX123456')", [
      id,
    ]);
    expect(await titles(sara)).toContain(
      "Ayesha says they paid Rs 3,100 by JazzCash. Confirm when you receive it",
    );
    // Once the patient has paid, the list is locked.
    await expect(
      call(sara, "select public.add_supply($1,'Gloves',1,5000)", [id]),
    ).rejects.toThrow("already paid");
    await call(sara, "select public.confirm_received($1)", [id]);
    const p = (
      await db.query(
        "select amount_minor,supplies_minor from public.payments where booking_id=$1",
        [id],
      )
    ).rows[0];
    expect(p).toEqual({ amount_minor: 250000, supplies_minor: 60000 });
    const e = (
      await db.query(
        "select gross_minor,commission_minor from public.earnings where booking_id=$1",
        [id],
      )
    ).rows[0];
    expect(e).toEqual({ gross_minor: 250000, commission_minor: 25000 });
    expect((await items(sara, id)).every((i) => i.status === "Approved")).toBe(
      true,
    );
  });

  it("a questioned item must be sorted out; in-person agreement lets cash be confirmed", async () => {
    const id = await startedVisit(200000);
    const a = (
      await call(
        sara,
        "select public.add_supply($1,'Stitches (suture pack)',1,150000) as id",
        [id],
      )
    ).rows[0].id as string;
    const b = (
      await call(
        sara,
        "select public.add_supply($1,'Gauze and bandage',1,10000) as id",
        [id],
      )
    ).rows[0].id as string;
    const list = await items(ayesha, id);
    expect(list.find((i) => i.id === a)?.above_guide).toBe(true);
    expect(list.find((i) => i.id === b)?.above_guide).toBe(false);
    await expect(
      call(ayesha, "select public.question_supply($1,'no')", [a]),
    ).rejects.toThrow("Say briefly");
    await call(ayesha, "select public.question_supply($1,$2)", [
      a,
      "Only two stitches were used",
    ]);
    expect((await titles(sara)).at(-1)).toBe(
      'Ayesha questioned "Stitches (suture pack)": Only two stitches were used',
    );
    await expect(
      call(ayesha, "select public.mark_paid($1,'Cash')", [id]),
    ).rejects.toThrow("Sort out the questioned items");
    await expect(
      call(sara, "select public.confirm_received($1,'Cash')", [id]),
    ).rejects.toThrow("questioned an item");
    await call(sara, "select public.remove_supply($1)", [a]);
    await call(
      sara,
      "select public.add_supply($1,'Stitches (suture pack)',1,60000,null,true)",
      [id],
    );
    await call(sara, "select public.agree_supply_in_person($1)", [b]);
    await call(sara, "select public.confirm_received($1,'Cash')", [id]);
    const p = (
      await db.query(
        "select amount_minor,supplies_minor,status from public.payments where booking_id=$1",
        [id],
      )
    ).rows[0];
    expect(p).toEqual({
      amount_minor: 200000,
      supplies_minor: 70000,
      status: "Paid",
    });
    await expect(
      call(sara, "select public.remove_supply($1)", [b]),
    ).rejects.toThrow("already paid");
  });
});

describe("attacks", () => {
  it("nobody else can read, change, approve or question a visit's items", async () => {
    const id = await startedVisit(150000);
    const item = (
      await call(sara, "select public.add_supply($1,'Syringe',2,3000) as id", [
        id,
      ])
    ).rows[0].id as string;
    for (const [who, sql, params] of [
      [hina, "select public.remove_supply($1)", [item]],
      [hina, "select public.agree_supply_in_person($1)", [item]],
      [stranger, "select public.question_supply($1,'Not mine at all')", [item]],
      [stranger, "select public.approve_supplies($1)", [id]],
      [sara, "select public.approve_supplies($1)", [id]],
      [ayesha, "select public.add_supply($1,'Gloves',1,5000)", [id]],
      [ayesha, "select public.remove_supply($1)", [item]],
      [hina, "select * from public.visit_supplies($1)", [id]],
      [stranger, "select * from public.pay_details($1)", [id]],
      [ayesha, "select public.save_supply_guide(null,'Hack',100,200)", []],
    ] as [string, string, unknown[]][])
      await expect(call(who, sql, params)).rejects.toThrow();
    // Prices can't be negative, fractional rupees or huge.
    for (const price of [-100, 150, 6000000])
      await expect(
        call(sara, "select public.add_supply($1,'Gloves',1,$2)", [id, price]),
      ).rejects.toThrow("Enter a price");
    expect((await items(ayesha, id)).map((i) => i.status)).toEqual(["Pending"]);
  });
});

describe("the admin's view", () => {
  it("keeps the price guide and flags heavy or above-guide bills", async () => {
    await expect(
      call(
        sara,
        "select public.save_supply_guide(null,'Nebulizer mask',10000,30000)",
      ),
    ).rejects.toThrow("Not permitted");
    await call(
      admin,
      "select public.save_supply_guide(null,'Nebulizer mask',10000,30000)",
    );
    await expect(
      call(
        admin,
        "select public.save_supply_guide(null,'nebulizer mask',10000,30000)",
      ),
    ).rejects.toThrow("already in the guide");
    expect(
      (await call(sara, "select name from public.supply_guide()")).rows.map(
        (r) => r.name,
      ),
    ).toContain("Nebulizer mask");
    const id = await startedVisit(100000);
    await call(
      sara,
      "select public.add_supply($1,'Urinary catheter',2,90000)",
      [id],
    );
    const board = (await call(admin, "select * from public.supplies_board()"))
      .rows;
    expect(board.find((v) => v.booking_id === id)).toMatchObject({
      heavy: true,
      above_guide: 1,
      supplies_minor: 180000,
    });
    await expect(
      call(sara, "select * from public.supplies_board()"),
    ).resolves.toMatchObject({ rows: [] });
  });

  it("carries an offer's estimate to the visit when the patient chooses it", async () => {
    await db.query("update public.settings set min_notice_minutes=60");
    const r = await call(
      ayesha,
      "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6) as id",
      [
        service,
        hoursFromNow(30).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        300000,
      ],
    );
    const id = r.rows[0].id as string;
    await call(hina, "select public.offer_visit($1,300000,null,40000)", [id]);
    const offer = (
      await call(ayesha, "select * from public.offers_for($1)", [id])
    ).rows[0];
    expect(offer.supplies_minor).toBe(40000);
    await call(ayesha, "select public.choose_offer($1)", [offer.offer_id]);
    const b = (
      await db.query(
        "select supplies_estimate_minor from public.bookings where id=$1",
        [id],
      )
    ).rows[0];
    expect(b).toEqual({ supplies_estimate_minor: 40000 });
  });
});

describe("abuse limits (057)", () => {
  it("caps support requests and visit requests per day", async () => {
    await db.query(
      "insert into public.support_requests(user_id,subject,message) select $1,'Synthetic subject','Synthetic message' from generate_series(1,10)",
      [stranger],
    );
    await expect(
      call(
        stranger,
        "select public.create_support(null,'Synthetic subject','Synthetic message text')",
      ),
    ).rejects.toThrow("many support requests today");
    await db.query(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key)
       select $1,$2,null,now()+make_interval(days=>100+g),now()+make_interval(days=>100+g,hours=>1),now()+make_interval(days=>100+g,hours=>1),
        'Synthetic address 1','Peshawar','Pending Assignment',300000,'PKR',gen_random_uuid() from generate_series(1,60) g`,
      [stranger, service],
    );
    await expect(
      call(
        stranger,
        "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5)",
        [
          service,
          hoursFromNow(24 * 40).toISOString(),
          "12 Garden Lane, synthetic",
          "Peshawar",
          randomUUID(),
        ],
      ),
    ).rejects.toThrow("many visit requests today");
  });
});
