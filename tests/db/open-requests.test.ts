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
let sara: string; // Peshawar nurse, female
let hina: string; // Peshawar nurse, male (for the gender checks)
let lahore: string; // a nurse in another area
let mardan: string; // the only nurse in Mardan, male
let ayesha: string;
let bilal: string;
let zara: string;
let omar: string;

type Row = Record<string, unknown>;
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Row>(sql, params));
const near = (a: unknown, b: Date) =>
  Math.abs(new Date(a as string).getTime() - b.getTime()) < 120000;
async function post(
  patient: string,
  startHours: number,
  price = 350000,
  opts: { gender?: string; key?: string; area?: string } = {},
) {
  const r = await call(
    patient,
    "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6,p_gender=>$7) as id",
    [
      service,
      hoursFromNow(startHours).toISOString(),
      "12 Garden Lane, synthetic",
      opts.area ?? "Peshawar",
      opts.key ?? randomUUID(),
      price,
      opts.gender ?? null,
    ],
  );
  return r.rows[0].id as string;
}
const mine = async (provider: string) =>
  (await call(provider, "select * from public.open_requests_for_me()")).rows;
const offer = async (
  provider: string,
  booking: string,
  price: number,
  note: string | null = null,
) =>
  (
    await call(provider, "select public.make_offer($1,$2,$3) as id", [
      booking,
      price,
      note,
    ])
  ).rows[0].id as string;
const offers = async (patient: string, booking: string) =>
  (await call(patient, "select * from public.offers_for($1)", [booking])).rows;
const choose = (patient: string, offerId: string) =>
  call(patient, "select public.choose_offer($1)", [offerId]);
const newPatient = (name = "Test Patient") =>
  createAccount(db, "patient", name);
const booking = async (id: string) =>
  (await db.query<Row>("select * from public.bookings where id=$1", [id]))
    .rows[0];
const titles = async (user: string, booking?: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1 and ($2::uuid is null or booking_id=$2)",
      [user, booking ?? null],
    )
  ).rows.map((r) => r.title);

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = (area: string) => ({
    area,
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 30),
  });
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    ...window("Peshawar"),
  });
  hina = await verifiedProvider(db, {
    name: "Hina Malik",
    ...window("Peshawar"),
  });
  lahore = await verifiedProvider(db, {
    name: "Lahore Nurse",
    ...window("Lahore"),
  });
  mardan = await verifiedProvider(db, {
    name: "Mardan Nurse",
    ...window("Mardan"),
  });
  await db.query(
    "update public.provider_profiles set gender='Female' where id=$1",
    [sara],
  );
  await db.query(
    "update public.provider_profiles set gender='Male' where id=any($1::uuid[])",
    [[hina, mardan]],
  );
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
  zara = await createAccount(db, "patient", "Zara Ali");
  omar = await createAccount(db, "patient", "Omar Farooq");
});

describe("posting an open request", () => {
  it("allows prices from 70% to 150% of the standard price, in Rs 100 steps", async () => {
    expect(
      (await db.query("select * from private.price_band(350000)")).rows[0],
    ).toEqual({ min_minor: 250000, max_minor: 520000 });
    for (const bad of [240000, 530000, 355000])
      await expect(post(bilal, 200, bad)).rejects.toThrow(
        "Price outside the allowed range",
      );
    expect(await post(bilal, 200, 520000)).toBeTruthy();
  });

  it("needs 2 hours' notice and stays open for at most 1 hour", async () => {
    await expect(post(omar, 1.5)).rejects.toThrow("Visit too soon for offers");
    const soon = await post(omar, 2.1);
    expect(near((await booking(soon)).open_until, hoursFromNow(1))).toBe(true);
    // With a longer window setting, the request closes an hour before the visit instead.
    await db.query("update public.settings set open_request_minutes=240");
    try {
      const later = await post(omar, 3.5);
      expect(near((await booking(later)).open_until, hoursFromNow(2.5))).toBe(
        true,
      );
    } finally {
      await db.query("update public.settings set open_request_minutes=60");
    }
  });

  it("returns the same request when the patient retries", async () => {
    const key = randomUUID();
    const first = await post(bilal, 210, 350000, { key });
    expect(await post(bilal, 210, 350000, { key })).toBe(first);
    expect(
      (
        await db.query(
          "select count(*)::int n from public.bookings where request_key=$1",
          [key],
        )
      ).rows[0],
    ).toEqual({ n: 1 });
  });

  it("allows at most 3 open requests per patient, and one at a time for the same visit time", async () => {
    await post(zara, 300);
    await post(zara, 310);
    await post(zara, 320);
    await expect(post(zara, 330)).rejects.toThrow("Too many open requests");
    await post(ayesha, 50);
    await expect(post(ayesha, 50.5)).rejects.toThrow(
      "You already have an open request at this time",
    );
  });
});

describe("who sees an open request", () => {
  it("shows it only to eligible professionals, without the address or phone", async () => {
    const id = await post(ayesha, 30);
    const seen = (await mine(sara)).find((r) => r.booking_id === id)!;
    expect(seen).toMatchObject({
      area: "Peshawar",
      patient_first_name: "Ayesha",
      patient_price_minor: 350000,
      standard_price_minor: 350000,
      band_min_minor: 250000,
      band_max_minor: 520000,
      urgent: false,
      private_request: false,
    });
    expect(Object.keys(seen)).not.toContain("address");
    expect((await mine(hina)).some((r) => r.booking_id === id)).toBe(true);
    expect((await mine(lahore)).some((r) => r.booking_id === id)).toBe(false);
    // Professionals read the visit itself only after it is confirmed with them.
    expect(
      (
        await call(sara, "select address from public.bookings where id=$1", [
          id,
        ])
      ).rows,
    ).toEqual([]);
  });

  it("respects the patient's female/male choice and hides requests from paused professionals", async () => {
    const id = await post(ayesha, 70, 350000, { gender: "Female" });
    expect((await mine(sara)).some((r) => r.booking_id === id)).toBe(true);
    expect((await mine(hina)).some((r) => r.booking_id === id)).toBe(false);
    await db.query(
      "insert into private.provider_pauses(provider_id,paused_until,reason) values($1,now()+interval '7 days','test')",
      [sara],
    );
    expect(await mine(sara)).toEqual([]);
    await expect(offer(sara, id, 350000)).rejects.toThrow(
      "This request is no longer open",
    );
    await db.query("delete from private.provider_pauses where provider_id=$1", [
      sara,
    ]);
  });

  it("marks visits within 6 hours as urgent", async () => {
    const id = await post(bilal, 4);
    expect((await mine(hina)).find((r) => r.booking_id === id)!.urgent).toBe(
      true,
    );
  });
});

describe("offers", () => {
  it("keeps one live offer per professional, which can be changed and withdrawn", async () => {
    const id = await post(omar, 90);
    await offer(sara, id, 380000);
    await offer(sara, id, 400000, "8 years of ICU experience");
    const live = await offers(omar, id);
    expect(live.length).toBe(1);
    expect(live[0]).toMatchObject({
      price_minor: 400000,
      note: "8 years of ICU experience",
      accepted_patient_price: false,
      public_name: "Sara Ahmed",
    });
    await call(sara, "select public.withdraw_offer($1)", [id]);
    expect(await offers(omar, id)).toEqual([]);
    await expect(offer(sara, id, 600000)).rejects.toThrow(
      "Price outside the allowed range",
    );
    await expect(offer(sara, id, 350000, "x".repeat(201))).rejects.toThrow();
    await expect(offers(bilal, id)).rejects.toThrow("Not permitted");
  });

  it("confirms the visit instantly when the patient chooses an offer", async () => {
    const nadia = await newPatient("Nadia Iqbal");
    const id = await post(nadia, 110, 370000);
    const saraOffer = await offer(sara, id, 400000, "Can bring a BP machine");
    const hinaOffer = await offer(hina, id, 370000);
    const list = await offers(nadia, id);
    expect(list.map((o) => o.offer_id)).toEqual([hinaOffer, saraOffer]); // cheapest first
    expect(list[0].accepted_patient_price).toBe(true);
    await choose(nadia, saraOffer);
    const b = await booking(id);
    expect(b).toMatchObject({
      status: "Confirmed",
      provider_id: sara,
      price_minor: 400000,
      open_until: null,
    });
    expect(b.accepted_at).not.toBeNull();
    const states = (
      await db.query<{ id: string; status: string }>(
        "select id,status from public.booking_offers where booking_id=$1",
        [id],
      )
    ).rows;
    expect(Object.fromEntries(states.map((s) => [s.id, s.status]))).toEqual({
      [saraOffer]: "Chosen",
      [hinaOffer]: "Lost",
    });
    expect((await mine(hina)).some((r) => r.booking_id === id)).toBe(false);
    expect(
      (
        await call(sara, "select address from public.bookings where id=$1", [
          id,
        ])
      ).rows,
    ).toEqual([{ address: "12 Garden Lane, synthetic" }]);
    expect(await titles(nadia, id)).toContain("Your visit is confirmed");
    expect(await titles(sara, id)).toContain("Visit confirmed");
    expect(await titles(hina, id)).toContain("The patient chose another offer");
    // A double tap, or choosing the losing offer, changes nothing.
    await expect(choose(nadia, saraOffer)).rejects.toThrow(
      "This request is no longer open",
    );
    await expect(choose(nadia, hinaOffer)).rejects.toThrow(
      "This request is no longer open",
    );
  });

  it("refuses an offer from a professional booked elsewhere at that time, and keeps the request open", async () => {
    const p1 = await newPatient();
    const p2 = await newPatient();
    const first = await post(p1, 130);
    const second = await post(p2, 130.25, 350000);
    const a = await offer(hina, first, 350000);
    const b = await offer(hina, second, 350000);
    await choose(p1, a);
    await expect(choose(p2, b)).rejects.toThrow(
      "This professional is no longer free",
    );
    expect(await booking(second)).toMatchObject({
      status: "Requested",
      provider_id: null,
    });
  });

  it("lets the patient re-post or ask the care team when the hour ends without a deal", async () => {
    const p = await newPatient();
    const id = await post(p, 150);
    await offer(sara, id, 380000);
    const late = (
      await db.query<{ id: string }>(
        "select id from public.booking_offers where booking_id=$1",
        [id],
      )
    ).rows[0].id;
    await db.query(
      "update public.bookings set open_until=now()-interval '1 minute' where id=$1",
      [id],
    );
    expect(await offers(p, id)).toEqual([]);
    expect((await mine(sara)).some((r) => r.booking_id === id)).toBe(false);
    await expect(choose(p, late)).rejects.toThrow(
      "This request is no longer open",
    );
    await db.query("select private.tidy_open_requests()");
    expect(
      (
        await db.query(
          "select status from public.booking_offers where booking_id=$1",
          [id],
        )
      ).rows,
    ).toEqual([{ status: "Expired" }]);
    await call(p, "select public.repost_request($1,$2)", [id, 420000]);
    expect(await booking(id)).toMatchObject({
      status: "Requested",
      price_minor: 420000,
      patient_price_minor: 420000,
    });
    expect(near((await booking(id)).open_until, hoursFromNow(1))).toBe(true);
    expect((await mine(sara)).find((r) => r.booking_id === id)).toMatchObject({
      my_offer_minor: null,
      patient_price_minor: 420000,
    });
    await call(p, "select public.hand_to_care_team($1)", [id]);
    expect(await booking(id)).toMatchObject({
      status: "Pending Assignment",
      price_minor: 350000,
      open_until: null,
    });
  });

  it("leaves a female-only request with no match open without offers, then lets it go to the care team", async () => {
    const p = await newPatient();
    const id = await post(p, 170, 350000, { gender: "Female", area: "Mardan" });
    expect((await mine(mardan)).some((r) => r.booking_id === id)).toBe(false);
    expect(await offers(p, id)).toEqual([]);
    await db.query(
      "update public.bookings set open_until=now()-interval '1 minute' where id=$1",
      [id],
    );
    await call(p, "select public.hand_to_care_team($1)", [id]);
    expect((await booking(id)).status).toBe("Pending Assignment");
  });

  it("cancels a request whose visit time passed with no deal", async () => {
    const id = await post(await newPatient(), 2.5, 350000);
    await db.query(
      "update public.bookings set starts_at=now()-interval '1 hour',ends_at=now(),busy_until=now()+interval '30 minutes',open_until=now()-interval '2 hours' where id=$1",
      [id],
    );
    await db.query("select private.tidy_open_requests()");
    expect((await booking(id)).status).toBe("Cancelled");
    const reason = await db.query(
      "select reason from public.booking_history where booking_id=$1 order by created_at desc limit 1",
      [id],
    );
    expect(reason.rows[0]).toEqual({ reason: "No deal before the visit time" });
  });
});

describe("private requests to one professional", () => {
  it("work 3 hours ahead, stay private, and the patient can accept a counter-offer", async () => {
    const r = await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(3).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    );
    const id = r.rows[0].id as string;
    expect(near((await booking(id)).respond_by, hoursFromNow(1))).toBe(true);
    expect((await mine(hina)).some((x) => x.booking_id === id)).toBe(false);
    expect((await mine(sara)).find((x) => x.booking_id === id)).toMatchObject({
      private_request: true,
      patient_price_minor: 350000,
    });
    const counter = await offer(sara, id, 380000);
    await choose(ayesha, counter);
    expect(await booking(id)).toMatchObject({
      status: "Confirmed",
      provider_id: sara,
      price_minor: 380000,
    });
  });
});

describe("keeping professionals informed without flooding them", () => {
  it("tells professionals about each new request in the app, but emails at most once per 15 minutes", async () => {
    await db.query(
      "delete from private.email_outbox o using public.notifications n where n.id=o.notification_id and n.user_id=$1 and n.event_key like 'open:%'",
      [hina],
    );
    const one = await post(await newPatient(), 190);
    const two = await post(await newPatient(), 195);
    expect((await titles(hina, one)).length).toBe(1);
    expect((await titles(hina, two)).length).toBe(1);
    const emails = await db.query<{ n: number }>(
      "select count(*)::int n from private.email_outbox o join public.notifications n on n.id=o.notification_id where n.user_id=$1 and n.event_key like 'open:%'",
      [hina],
    );
    expect(emails.rows[0].n).toBe(1);
  });

  it("refuses the 31st offer change by one professional within an hour", async () => {
    const id = await post(await newPatient(), 230);
    await db.query("delete from private.offer_events where provider_id=$1", [
      hina,
    ]);
    for (let i = 0; i < 30; i++) await offer(hina, id, i % 2 ? 360000 : 370000);
    await expect(offer(hina, id, 380000)).rejects.toThrow(
      "Too many offer changes",
    );
  });
});
