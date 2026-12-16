import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  karachiOn,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let service: string;
let sara: string; // Female
let omar: string; // Male
let nadia: string; // not set
let ayesha: string;
let admin: string;
const mismatch = "This professional does not match the requested gender";

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function pro(name: string, gender: string | null) {
  const id = await verifiedProvider(db, {
    name,
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  });
  await db.query("update public.provider_profiles set gender=$2 where id=$1", [
    id,
    gender,
  ]);
  return id;
}
const request = (start: Date, provider: string | null, gender: string | null) =>
  call(
    ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6,p_gender=>$7) as id",
    [
      service,
      start.toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
      gender,
    ],
  );

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await pro("Sara Ahmed", "Female");
  omar = await pro("Omar Farooq", "Male");
  nadia = await pro("Nadia Iqbal", null);
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

describe("female or male professional choice", () => {
  it("professionals save their gender, and only Female or Male is accepted", async () => {
    const zara = await createAccount(db, "provider", "Zara Noor");
    const save = (gender: string) =>
      call(
        zara,
        "select public.save_provider(p_name=>$1,p_qualifications=>$2,p_experience=>$3,p_specialisation=>$4,p_areas=>$5,p_bio=>$6,p_phone=>$7,p_services=>$8,p_gender=>$9)",
        [
          "Zara Noor",
          "Synthetic qualification",
          4,
          "Home nursing",
          ["Peshawar"],
          "Synthetic profile",
          "+920000000000",
          [service],
          gender,
        ],
      );
    await save("Female");
    const row = await db.query<{ gender: string }>(
      "select gender from public.provider_profiles where id=$1",
      [zara],
    );
    expect(row.rows[0].gender).toBe("Female");
    await expect(save("Other")).rejects.toThrow(
      "Check professional profile fields",
    );
  });

  it("a request honours the preference", async () => {
    await request(karachiOn(1, 10), sara, "Female");
    await expect(request(karachiOn(1, 12), omar, "Female")).rejects.toThrow(
      mismatch,
    );
    await expect(request(karachiOn(1, 14), nadia, "Female")).rejects.toThrow(
      mismatch,
    );
    await request(karachiOn(1, 16), omar, null);
    await expect(request(karachiOn(2, 10), null, "Someone")).rejects.toThrow(
      "Choose a female or male professional, or no preference",
    );
  });

  it("the care team's offer must match the preference", async () => {
    const r = await request(karachiOn(2, 12), null, "Male");
    const id = r.rows[0].id;
    await expect(
      call(admin, "select public.assign_booking($1,$2,$3)", [
        id,
        sara,
        "Offer",
      ]),
    ).rejects.toThrow(mismatch);
    await call(admin, "select public.assign_booking($1,$2,$3)", [
      id,
      omar,
      "Offer",
    ]);
    const row = await db.query<{ provider_id: string }>(
      "select provider_id from public.bookings where id=$1",
      [id],
    );
    expect(row.rows[0].provider_id).toBe(omar);
  });

  it("care courses carry the preference to every visit", async () => {
    const r = await call(
      ayesha,
      "select public.request_course(p_service=>$1,p_first_start=>$2,p_weekdays=>$3::integer[],p_visits=>$4,p_address=>$5,p_area=>$6,p_request_key=>$7,p_provider=>$8,p_gender=>$9) as id",
      [
        service,
        karachiOn(3, 10).toISOString(),
        [3],
        2,
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        null,
        "Female",
      ],
    );
    const course = r.rows[0].id;
    const visits = await db.query<{ gender_preference: string }>(
      "select gender_preference from public.bookings where course_id=$1",
      [course],
    );
    expect(visits.rows.map((v) => v.gender_preference)).toEqual([
      "Female",
      "Female",
    ]);
    await expect(
      call(ayesha, "select public.choose_course_provider($1,$2)", [
        course,
        omar,
      ]),
    ).rejects.toThrow(mismatch);
    await call(ayesha, "select public.choose_course_provider($1,$2)", [
      course,
      sara,
    ]);
  });

  it("search and course candidates filter by gender", async () => {
    const female = await call(
      ayesha,
      "select id,gender from public.discover_providers(p_area=>'Peshawar',p_gender=>'Female')",
    );
    expect(female.rows.map((r) => r.id)).toEqual([sara]);
    const any = await call(
      ayesha,
      "select id from public.discover_providers(p_area=>'Peshawar')",
    );
    expect(any.rows.map((r) => r.id).sort()).toEqual(
      [sara, omar, nadia].sort(),
    );
    const starts = [
      karachiOn(4, 15),
      new Date(karachiOn(4, 15).getTime() + 7 * 86400000),
    ].map((d) => d.toISOString());
    const male = await call(
      ayesha,
      "select id from public.course_candidates($1,$2,$3::timestamptz[],$4)",
      [service, "Peshawar", starts, "Male"],
    );
    expect(male.rows.map((r) => r.id)).toEqual([omar]);
  });
});
