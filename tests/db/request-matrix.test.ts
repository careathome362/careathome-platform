// Every patient-to-professional request path, for both professions: who receives it, every answer, and the visit after it.
import { randomUUID } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  completeChecklist,
  createAccount,
  freshDatabase,
  hoursFromNow,
  karachiOn,
} from "./harness";

type Row = Record<string, unknown>;
type Profession = "nurse" | "physiotherapist";

let db: PGlite;
const services = {} as Record<Profession, string>;
const pros = {} as Record<
  Profession,
  { female: string; male: string; other: string }
>;
let patient: string;
let admin: string;

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Row>(sql, params));
const booking = async (id: string) =>
  (await db.query<Row>("select * from public.bookings where id=$1", [id]))
    .rows[0];
const titles = async (user: string, id: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 and booking_id=$2",
      [user, id],
    )
  ).rows.map((r) => r.title);
const openFor = async (provider: string) =>
  (
    await call(provider, "select * from public.open_requests_for_me()")
  ).rows.map((r) => r.id ?? r.booking_id);
const seesRequest = async (provider: string, id: string) =>
  (await call(provider, "select * from public.provider_requests($1)", [id]))
    .rows.length > 0;

async function service(profession: Profession) {
  const r = await db.query<{ id: string }>(
    `insert into public.services(name,category,description,duration_minutes,price_minor,currency)
     values($1,$2,'Synthetic service for the request matrix.',60,350000,'PKR') returning id`,
    [
      profession === "nurse" ? "Home nursing visit" : "Home physiotherapy",
      profession,
    ],
  );
  return r.rows[0].id;
}

async function professional(
  profession: Profession,
  name: string,
  gender: "Female" | "Male",
  area = "Peshawar",
) {
  const r = await db.query<{ id: string }>(
    `insert into public.identity_users(name,email,"emailVerified","accountType",profession)
     values($1,$2,true,'provider',$3) returning id`,
    [name, `${randomUUID()}@careathome.test`, profession],
  );
  const id = r.rows[0].id;
  await db.query(
    `update public.provider_profiles set public_name=$2,qualifications='Synthetic qualification',
     experience_years=6,specialisation='Home care',areas=array[$3]::text[],bio='Synthetic profile',
     verification='Verified',gender=$4 where id=$1`,
    [id, name, area, gender],
  );
  await db.query(
    "insert into public.provider_services(provider_id,service_id) values($1,$2)",
    [id, services[profession]],
  );
  await db.query(
    "insert into public.availability(provider_id,starts_at,ends_at) values($1,$2,$3)",
    [id, hoursFromNow(-2).toISOString(), hoursFromNow(24 * 60).toISOString()],
  );
  await completeChecklist(db, id, profession);
  return id;
}

let slot = 30;
/** A fresh start time, a few hours apart, so no two test visits overlap for one professional. */
const nextStart = () => hoursFromNow((slot += 5));

async function direct(
  profession: Profession,
  provider: string | null,
  opts: { gender?: string; start?: Date } = {},
) {
  const r = await call(
    patient,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6,p_gender=>$7) as id",
    [
      services[profession],
      (opts.start ?? nextStart()).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
      opts.gender ?? null,
    ],
  );
  return r.rows[0].id as string;
}
async function open(profession: Profession, gender: string | null = null) {
  const r = await call(
    patient,
    "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6,p_gender=>$7) as id",
    [
      services[profession],
      nextStart().toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      370000,
      gender,
    ],
  );
  return r.rows[0].id as string;
}
const offer = async (provider: string, id: string, price: number) =>
  (
    await call(provider, "select public.make_offer($1,$2,$3) as id", [
      id,
      price,
      "Synthetic note",
    ])
  ).rows[0].id as string;
const offersFor = async (id: string) =>
  (await call(patient, "select * from public.offers_for($1)", [id])).rows;

/** Patient-visible copy of a visit (through row security), to check what the patient sees. */
const patientView = async (id: string) =>
  (await call(patient, "select * from public.bookings where id=$1", [id]))
    .rows[0];
const providerView = async (provider: string, id: string) =>
  (await call(provider, "select * from public.bookings where id=$1", [id]))
    .rows[0];

beforeAll(async () => {
  db = await freshDatabase();
  services.nurse = await service("nurse");
  services.physiotherapist = await service("physiotherapist");
  for (const p of ["nurse", "physiotherapist"] as const)
    pros[p] = {
      female: await professional(p, `Female ${p}`, "Female"),
      male: await professional(p, `Male ${p}`, "Male"),
      other: await professional(p, `Lahore ${p}`, "Female", "Lahore"),
    };
  patient = await createAccount(db, "patient", "Matrix Patient");
  admin = await createAccount(db, "admin", "Matrix Admin");
});

const other = (p: Profession): Profession =>
  p === "nurse" ? "physiotherapist" : "nurse";

describe.each(["nurse", "physiotherapist"] as const)("%s", (profession) => {
  const P = () => pros[profession];

  describe("a request to a chosen professional", () => {
    it("reaches only that professional, with a notification and no address yet", async () => {
      const id = await direct(profession, P().female);
      expect((await booking(id)).status).toBe("Requested");
      expect(await seesRequest(P().female, id)).toBe(true);
      expect(await seesRequest(P().male, id)).toBe(false);
      expect(await seesRequest(pros[other(profession)].female, id)).toBe(false);
      expect((await titles(P().female, id)).length).toBeGreaterThan(0);
      expect(await titles(P().male, id)).toHaveLength(0);
      const seen = await call(
        P().female,
        "select * from public.provider_requests($1)",
        [id],
      );
      expect(JSON.stringify(seen.rows)).not.toContain("12 Garden Lane");
    });

    it("accept: confirmed for both sides and the patient is told", async () => {
      const id = await direct(profession, P().female);
      await call(P().female, "select public.accept_booking($1)", [id]);
      expect((await patientView(id)).status).toBe("Confirmed");
      expect((await providerView(P().female, id)).address).toBe(
        "12 Garden Lane, synthetic",
      );
      expect(await titles(patient, id)).toContain("Your visit is confirmed");
      // Another professional cannot accept or see it.
      await expect(
        call(P().male, "select public.accept_booking($1)", [id]),
      ).rejects.toThrow();
      expect(await providerView(P().male, id)).toBeUndefined();
    });

    it("decline: the patient is told and can choose someone else, who can accept", async () => {
      const id = await direct(profession, P().female);
      await call(P().female, "select public.decline_booking($1,$2)", [
        id,
        "Outside my area",
      ]);
      const row = await patientView(id);
      expect(row.provider_id).toBeNull();
      expect(
        (await titles(patient, id)).some((t) => /couldn't take/.test(t)),
      ).toBe(true);
      await expect(
        call(patient, "select public.choose_provider($1,$2)", [id, P().female]),
      ).rejects.toThrow("already declined");
      await call(patient, "select public.choose_provider($1,$2)", [
        id,
        P().male,
      ]);
      expect(await seesRequest(P().male, id)).toBe(true);
      await call(P().male, "select public.accept_booking($1)", [id]);
      expect((await booking(id)).status).toBe("Confirmed");
    });

    it("counter-offer: the professional names a price and the patient takes it", async () => {
      const id = await direct(profession, P().female);
      const o = await offer(P().female, id, 380000);
      expect((await offersFor(id)).map((r) => r.offer_id)).toContain(o);
      await call(patient, "select public.choose_offer($1)", [o]);
      const row = await booking(id);
      expect(row.status).toBe("Confirmed");
      expect(row.price_minor).toBe(380000);
    });

    it("counter-offer withdrawn: the patient can no longer take it", async () => {
      const id = await direct(profession, P().female);
      const o = await offer(P().female, id, 390000);
      await call(P().female, "select public.withdraw_offer($1)", [id]);
      await expect(
        call(patient, "select public.choose_offer($1)", [o]),
      ).rejects.toThrow();
      expect((await booking(id)).status).toBe("Requested");
    });

    it("the patient cancels before an answer: the professional can no longer act", async () => {
      const id = await direct(profession, P().female);
      await call(patient, "select public.cancel_visit($1,$2,$3)", [
        id,
        "plans_changed",
        null,
      ]);
      expect((await booking(id)).status).toBe("Cancelled");
      await expect(
        call(P().female, "select public.accept_booking($1)", [id]),
      ).rejects.toThrow();
      await expect(offer(P().female, id, 380000)).rejects.toThrow();
    });

    it("the patient cancels a confirmed visit: the professional is told", async () => {
      const id = await direct(profession, P().female);
      await call(P().female, "select public.accept_booking($1)", [id]);
      await call(patient, "select public.cancel_visit($1,$2,$3)", [
        id,
        "plans_changed",
        null,
      ]);
      expect((await booking(id)).status).toBe("Cancelled");
      expect((await titles(P().female, id)).length).toBeGreaterThan(1);
    });

    it("the professional cancels a confirmed visit: it goes back out and the patient is told", async () => {
      const id = await direct(profession, P().female);
      await call(P().female, "select public.accept_booking($1)", [id]);
      await call(P().female, "select public.cancel_visit($1,$2,$3)", [
        id,
        "transport",
        null,
      ]);
      const row = await booking(id);
      expect(["Requested", "Reassignment Required"]).toContain(row.status);
      expect(row.provider_id).toBeNull();
      expect((await titles(patient, id)).length).toBeGreaterThan(1);
      // The same professional cannot take it back by offering.
      expect(await openFor(P().female)).not.toContain(id);
    });

    it("cannot be sent to a professional of the other profession", async () => {
      await expect(
        direct(profession, pros[other(profession)].female),
      ).rejects.toThrow();
    });

    it("cannot be sent to a professional outside the area", async () => {
      await expect(direct(profession, P().other)).rejects.toThrow();
    });

    it("a female-only request cannot go to a male professional", async () => {
      await expect(
        direct(profession, P().male, { gender: "Female" }),
      ).rejects.toThrow();
      const ok = await direct(profession, P().female, { gender: "Female" });
      expect((await booking(ok)).provider_id).toBe(P().female);
    });
  });

  describe("an open request", () => {
    // A patient may have at most 3 open requests at once, so each case starts with a new patient.
    beforeEach(async () => {
      patient = await createAccount(db, "patient", "Open Request Patient");
    });
    it("reaches every matching professional and nobody else", async () => {
      const id = await open(profession);
      expect(await openFor(P().female)).toContain(id);
      expect(await openFor(P().male)).toContain(id);
      expect(await openFor(P().other)).not.toContain(id);
      expect(await openFor(pros[other(profession)].female)).not.toContain(id);
      expect(await openFor(pros[other(profession)].male)).not.toContain(id);
    });

    it("a female-only open request reaches only female professionals", async () => {
      const id = await open(profession, "Female");
      expect(await openFor(P().female)).toContain(id);
      expect(await openFor(P().male)).not.toContain(id);
      await expect(offer(P().male, id, 370000)).rejects.toThrow();
    });

    it("two offers: the patient picks one, the other is closed", async () => {
      const id = await open(profession);
      const a = await offer(P().female, id, 370000);
      const b = await offer(P().male, id, 400000);
      expect((await offersFor(id)).length).toBe(2);
      await call(patient, "select public.choose_offer($1)", [b]);
      const row = await booking(id);
      expect(row.status).toBe("Confirmed");
      expect(row.provider_id).toBe(P().male);
      expect(row.price_minor).toBe(400000);
      await expect(
        call(patient, "select public.choose_offer($1)", [a]),
      ).rejects.toThrow();
      expect(await openFor(P().female)).not.toContain(id);
      expect(await titles(P().male, id)).not.toHaveLength(0);
    });

    it("a professional can withdraw an offer; the request stays open to others", async () => {
      const id = await open(profession);
      const a = await offer(P().female, id, 370000);
      await call(P().female, "select public.withdraw_offer($1)", [id]);
      expect((await offersFor(id)).map((r) => r.offer_id)).not.toContain(a);
      expect(await openFor(P().male)).toContain(id);
      await offer(P().male, id, 380000);
      expect((await offersFor(id)).length).toBe(1);
    });

    it("the patient cancels while offers are open: offers close", async () => {
      const id = await open(profession);
      const a = await offer(P().female, id, 370000);
      await call(patient, "select public.cancel_visit($1,$2,$3)", [
        id,
        "found_other_care",
        null,
      ]);
      expect((await booking(id)).status).toBe("Cancelled");
      expect(await openFor(P().male)).not.toContain(id);
      await expect(
        call(patient, "select public.choose_offer($1)", [a]),
      ).rejects.toThrow();
    });

    it("a professional of the other profession cannot offer", async () => {
      const id = await open(profession);
      await expect(
        offer(pros[other(profession)].female, id, 370000),
      ).rejects.toThrow();
    });
  });

  describe("a care course", () => {
    async function course(provider: string | null) {
      const r = await call(
        patient,
        "select public.request_course(p_service=>$1,p_first_start=>$2,p_weekdays=>$3,p_visits=>$4,p_address=>$5,p_area=>$6,p_request_key=>$7,p_provider=>$8) as id",
        [
          services[profession],
          karachiOn(profession === "nurse" ? 1 : 2, 10, 30).toISOString(),
          [profession === "nurse" ? 1 : 2, profession === "nurse" ? 3 : 4],
          4,
          "12 Garden Lane, synthetic",
          "Peshawar",
          randomUUID(),
          provider,
        ],
      );
      return r.rows[0].id as string;
    }
    const visits = async (id: string) =>
      (
        await db.query<Row>(
          "select status,provider_id from public.bookings where course_id=$1",
          [id],
        )
      ).rows;

    it("accept as a whole: every visit is confirmed with that professional", async () => {
      const id = await course(P().female);
      expect(
        await seesRequest(
          P().female,
          (
            await db.query<Row>(
              "select id from public.bookings where course_id=$1 limit 1",
              [id],
            )
          ).rows[0].id as string,
        ),
      ).toBe(true);
      await call(P().female, "select public.accept_course($1)", [id]);
      const v = await visits(id);
      expect(v).toHaveLength(4);
      expect(
        v.every(
          (x) => x.status === "Confirmed" && x.provider_id === P().female,
        ),
      ).toBe(true);
      await call(patient, "select public.cancel_course($1,$2)", [id, "Tidy"]);
    });

    it("decline as a whole: no visit stays with that professional", async () => {
      const id = await course(P().male);
      await call(P().male, "select public.decline_course($1,$2)", [
        id,
        "Outside my area",
      ]);
      const v = await visits(id);
      expect(v.every((x) => x.provider_id !== P().male)).toBe(true);
      await call(patient, "select public.cancel_course($1,$2)", [id, "Tidy"]);
    });

    it("the patient cancels the course before an answer", async () => {
      const id = await course(P().female);
      await call(patient, "select public.cancel_course($1,$2)", [id, "Tidy"]);
      expect((await visits(id)).every((x) => x.status === "Cancelled")).toBe(
        true,
      );
      await expect(
        call(P().female, "select public.accept_course($1)", [id]),
      ).rejects.toThrow();
    });
  });

  describe("after acceptance: chat, the visit, payment, review and SOS", () => {
    it("runs end to end", async () => {
      const start = hoursFromNow(6);
      const id = await direct(profession, P().female, { start });
      await call(P().female, "select public.accept_booking($1)", [id]);

      // Chat: both sides share one thread for the visit.
      const threads = await call(
        patient,
        "select * from public.chat_threads()",
      );
      const thread = threads.rows.find((t) => t.thread_id === id) as Row;
      expect(thread).toBeTruthy();
      expect(
        (
          await call(P().female, "select * from public.chat_threads()")
        ).rows.map((t) => t.thread_id),
      ).toContain(id);
      await call(patient, "select public.send_message($1,$2)", [
        id,
        "Hello from the patient",
      ]);
      const msgs = await call(
        P().female,
        "select * from public.chat_messages_for($1,null)",
        [id],
      );
      expect(JSON.stringify(msgs.rows)).toContain("Hello from the patient");
      // Another professional reads nothing from this chat.
      const outsider = await call(
        P().male,
        "select * from public.chat_messages_for($1,null)",
        [id],
      ).catch(() => ({ rows: [] }));
      expect(outsider.rows).toHaveLength(0);

      // Pay before the visit (demo checkout).
      await call(patient, "select public.start_payment($1,$2)", [id, "Card"]);
      await call(patient, "select public.simulate_payment($1,$2)", [
        id,
        "Paid",
      ]);
      const pay = await db.query<Row>(
        "select status,amount_minor from public.payments where booking_id=$1",
        [id],
      );
      expect(pay.rows[0].status).toBe("Paid");

      // Time passes: the visit is about to start.
      await db.query(
        "update public.bookings set starts_at=now()+interval '10 minutes',ends_at=now()+interval '70 minutes',busy_until=now()+interval '100 minutes' where id=$1",
        [id],
      );
      // SOS from the patient reaches the admin queue.
      const sos = await call(
        patient,
        "select public.raise_sos($1,null,null) as id",
        [id],
      );
      const report = await db.query<Row>(
        "select * from public.concern_reports where id=$1",
        [sos.rows[0].id],
      );
      expect(report.rows).toHaveLength(1);

      await call(P().female, "select public.start_visit($1,null,null,null)", [
        id,
      ]);
      await call(
        P().female,
        "select public.complete_visit($1,$2,$3,$4,$5,null,null,null)",
        [
          id,
          "Stable observations",
          "Patient feels better",
          "Synthetic notes",
          3,
        ],
      );
      expect((await booking(id)).status).toBe("Completed");
      const record = await call(
        patient,
        "select * from public.session_records where booking_id=$1",
        [id],
      );
      expect(record.rows).toHaveLength(1);
      await call(patient, "select public.submit_review($1,$2,$3)", [
        id,
        5,
        "Very kind",
      ]);
      await expect(
        call(
          P().male,
          "select * from public.session_records where booking_id=$1",
          [id],
        ),
      ).resolves.toMatchObject({ rows: [] });
    });
  });
});

describe("administrator", () => {
  it("offers a care-team request to a professional of the right profession only", async () => {
    for (const p of ["nurse", "physiotherapist"] as const) {
      const id = await direct(p, null);
      await expect(
        call(admin, "select public.assign_booking($1,$2,$3)", [
          id,
          pros[other(p)].female,
          "Wrong profession",
        ]),
      ).rejects.toThrow();
      await call(admin, "select public.assign_booking($1,$2,$3)", [
        id,
        pros[p].female,
        "Right profession",
      ]);
      expect(await seesRequest(pros[p].female, id)).toBe(true);
      await call(pros[p].female, "select public.accept_booking($1)", [id]);
      expect((await booking(id)).status).toBe("Confirmed");
    }
  });
});
