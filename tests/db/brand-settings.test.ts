// Brand and feature settings (058): the administrator names the service, sets its logo, contact
// details and notice, and switches features off. Everyone can read the brand; only admins change it;
// switched-off features are refused in the database for new records.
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
let service: string, sara: string, ayesha: string, admin: string;
const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const fails = async (
  user: string | null,
  sql: string,
  message: RegExp,
  params: unknown[] = [],
) => {
  await expect(call(user, sql, params)).rejects.toThrow(message);
};
const brand = async (user: string | null = null) =>
  (await call(user, "select public.brand() as b")).rows[0].b as Record<
    string,
    unknown
  > & { features: Record<string, boolean> };
const allOn = [true, true, true, true, true, true, true, true, true, true];
const features = (over: Partial<Record<number, boolean>>) =>
  allOn.map((v, i) => (i in over ? over[i]! : v));
const saveFeatures = (values: boolean[]) =>
  call(
    admin,
    "select public.save_features($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)",
    values,
  );
// A tiny valid PNG (1x1), like the server's normalised output starts.
const png =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-24),
    availableTo: hoursFromNow(24 * 30),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

describe("brand", () => {
  it("starts with the defaults and is readable by signed-out visitors", async () => {
    const b = await brand(null);
    expect(b.name).toBe("CareAtHome");
    expect(b.theme).toBe("emerald");
    expect(b.hasLogo).toBe(false);
    expect(Object.values(b.features).every(Boolean)).toBe(true);
  });

  it("lets an administrator rename the service and set contacts, and audits it", async () => {
    const before = (await brand()).version as number;
    await call(
      admin,
      "select public.save_brand('Sehat Ghar','Care that comes home.','ocean',' Help@Sehat.PK ','+92 300 1234567','Sehat Ghar (Pvt) Ltd','12 Mall Road, Lahore','Eid holidays: visits resume Monday.')",
    );
    const b = await brand(ayesha);
    expect(b).toMatchObject({
      name: "Sehat Ghar",
      tagline: "Care that comes home.",
      theme: "ocean",
      supportEmail: "help@sehat.pk",
      supportPhone: "+92 300 1234567",
      organisationName: "Sehat Ghar (Pvt) Ltd",
      notice: "Eid holidays: visits resume Monday.",
    });
    expect(b.version).toBe(before + 1);
    const audit = await db.query(
      "select 1 from public.audit_log where action='brand_saved' and actor=$1",
      [admin],
    );
    expect(audit.rows.length).toBe(1);
    // Empty optional fields clear them.
    await call(
      admin,
      "select public.save_brand('Sehat Ghar','','ocean','','','','','')",
    );
    expect(await brand()).toMatchObject({
      supportEmail: null,
      notice: null,
      tagline: "",
    });
  });

  it("refuses everyone but administrators", async () => {
    for (const user of [ayesha, sara, null])
      await fails(
        user,
        "select public.save_brand('Hacked','x','emerald','','','','','')",
        /Not permitted|permission denied/,
      );
    await fails(
      ayesha,
      "select public.save_features(false,false,false,false,false,false,false,false,false,false)",
      /Not permitted/,
    );
    await fails(sara, "select public.set_brand_logo($1)", /Not permitted/, [
      png,
    ]);
    await fails(ayesha, "select public.clear_brand_logo()", /Not permitted/);
    await fails(
      ayesha,
      "update public.settings set app_name='Hacked'",
      /permission denied/,
    );
    await fails(null, "select * from private.brand_logo", /permission denied/);
  });

  it("rejects markup, unknown colours and bad contacts", async () => {
    await fails(
      admin,
      "select public.save_brand('<script>','','emerald','','','','','')",
      /check constraint/,
    );
    await fails(
      admin,
      "select public.save_brand('A','','emerald','','','','','')",
      /check constraint/,
    );
    await fails(
      admin,
      "select public.save_brand('Fine','','neon','','','','','')",
      /check constraint/,
    );
    await fails(
      admin,
      "select public.save_brand('Fine','','emerald','not-an-email','','','','')",
      /check constraint/,
    );
    await fails(
      admin,
      "select public.save_brand('Fine','','emerald','','call me','','','')",
      /check constraint/,
    );
    await fails(
      admin,
      "select public.save_brand('Fine','','emerald','','','','','{{notice}}')",
      /check constraint/,
    );
  });

  it("stores only a PNG logo, serves it to everyone, and can go back to the built-in mark", async () => {
    await fails(admin, "select public.set_brand_logo($1)", /Choose a PNG/, [
      Buffer.from("<svg onload=alert(1)>").toString("base64"),
    ]);
    await call(admin, "select public.set_brand_logo($1)", [png]);
    expect((await brand()).hasLogo).toBe(true);
    const served = (await call(null, "select public.brand_logo() as l")).rows[0]
      .l;
    expect(served).toBe(png);
    await call(admin, "select public.clear_brand_logo()");
    expect((await brand()).hasLogo).toBe(false);
    expect(
      (await call(null, "select public.brand_logo() as l")).rows[0].l,
    ).toBeNull();
  });
});

describe("feature switches", () => {
  it("refuse new chat messages, wellbeing check-ins, family invites and open requests when off", async () => {
    // family, tracking, chat, open requests, courses, supplies, wellbeing, reviews, patients, professionals
    await saveFeatures(features({ 0: false, 2: false, 3: false, 6: false }));
    const b = await brand();
    expect(b.features).toMatchObject({
      family: false,
      chat: false,
      openRequests: false,
      wellbeing: false,
      courses: true,
    });
    await fails(
      ayesha,
      "select public.save_wellbeing(4,'')",
      /Feature off: wellbeing/,
    );
    await fails(
      ayesha,
      "select public.invite_family($1,'Omar Khan','Son','updates')",
      /Feature off: family/,
      [randomUUID() + "@careathome.test"],
    );
    await fails(
      ayesha,
      "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6,p_gender=>null)",
      /Feature off: open_requests/,
      [
        service,
        hoursFromNow(48).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        350000,
      ],
    );
    // A direct booking with a chosen professional still works.
    const direct = await call(
      ayesha,
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(72).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        sara,
      ],
    );
    expect(direct.rows[0].id).toBeTruthy();
    await call(sara, "select public.accept_booking($1)", [direct.rows[0].id]);
    await fails(
      ayesha,
      "select public.send_message($1,'Hello')",
      /Feature off: chat/,
      [direct.rows[0].id],
    );
  });

  it("work again once switched back on", async () => {
    await saveFeatures(allOn);
    await call(ayesha, "select public.save_wellbeing(4,'')");
    const r = await call(
      ayesha,
      "select public.post_open_request(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_price=>$6,p_gender=>null) as id",
      [
        service,
        hoursFromNow(50).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        350000,
      ],
    );
    expect(r.rows[0].id).toBeTruthy();
    const audit = await db.query<{ n: number }>(
      "select count(*)::int as n from public.audit_log where action='features_saved'",
    );
    expect(audit.rows[0].n).toBe(2);
  });

  it("pause new patient or professional sign-ups separately", async () => {
    await saveFeatures(features({ 8: false }));
    await expect(createAccount(db, "patient", "New Patient")).rejects.toThrow(
      /Feature off: signup_patients/,
    );
    expect(await createAccount(db, "provider", "New Nurse")).toBeTruthy();
    await saveFeatures(features({ 9: false }));
    await expect(createAccount(db, "provider", "Other Nurse")).rejects.toThrow(
      /Feature off: signup_professionals/,
    );
    expect(await createAccount(db, "patient", "Another Patient")).toBeTruthy();
    await saveFeatures(allOn);
  });

  it("do not touch seeds or background jobs (no signed-in user)", async () => {
    await saveFeatures(features({ 6: false }));
    await db.query(
      "insert into private.wellbeing_checkins(patient_id,day,score) values($1,current_date-1,3)",
      [ayesha],
    );
    await saveFeatures(allOn);
  });
});
