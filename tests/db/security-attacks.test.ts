// Security test (Dec 18): someone signed in tries to reach data or actions that are not theirs, across the
// features added since the last security review (live tracking, family, wellbeing, commission, admin tools,
// photos, data export).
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
let service: string, sara: string, nadia: string;
let ayesha: string, omar: string, stranger: string, admin: string;
let visit: string, link: string;
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const email = async (id: string) =>
  (
    await db.query<{ email: string }>(
      "select email from public.identity_users where id=$1",
      [id],
    )
  ).rows[0].email;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const open = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-30),
    availableTo: hoursFromNow(24 * 60),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...open });
  nadia = await verifiedProvider(db, { name: "Nadia Iqbal", ...open });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  omar = await createAccount(db, "patient", "Omar Khan");
  stranger = await createAccount(db, "patient", "Someone Else");
  admin = await createAccount(db, "admin", "Demo Administrator");
  const r = await call(
    ayesha,
    "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
    [
      service,
      hoursFromNow(24 * 3).toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      sara,
    ],
  );
  visit = r.rows[0].id as string;
  await call(sara, "select public.accept_booking($1)", [visit]);
  // The visit starts in 30 minutes and the patient saved a home pin.
  await db.query(
    "update public.bookings set starts_at=now()+interval '30 minutes',ends_at=now()+interval '90 minutes',busy_until=now()+interval '120 minutes',visit_lat=34.01,visit_lng=71.52 where id=$1",
    [visit],
  );
  link = (
    await call(
      ayesha,
      "select public.invite_family($1,'Omar Khan','Son','updates') as id",
      [await email(omar)],
    )
  ).rows[0].id as string;
  await call(omar, "select public.accept_family($1)", [link]);
  await call(sara, "select public.start_trip($1,34.0,71.5,20)", [visit]);
});

describe("live tracking", () => {
  it("only the visit's professional can share or stop the trip", async () => {
    await expect(
      call(nadia, "select public.start_trip($1,34,71,10)", [visit]),
    ).rejects.toThrow();
    expect(
      (
        await call(
          nadia,
          "select public.share_trip_position($1,1,1,10) as ok",
          [visit],
        )
      ).rows[0].ok,
    ).toBe(false);
    await expect(
      call(ayesha, "select public.start_trip($1,34,71,10)", [visit]),
    ).rejects.toThrow();
    await call(nadia, "select public.stop_trip($1)", [visit]);
    await call(ayesha, "select public.stop_trip($1)", [visit]);
    const t = await call(ayesha, "select * from public.trip_for($1)", [visit]);
    expect(t.rows[0].active).toBe(true);
    expect(t.rows[0].lat).toBe(34);
  });

  it("strangers and other professionals cannot watch", async () => {
    for (const who of [stranger, nadia])
      await expect(
        call(who, "select * from public.trip_for($1)", [visit]),
      ).rejects.toThrow(/Not permitted/);
  });

  it("family followers see the professional's way but not the home pin", async () => {
    const t = await call(omar, "select * from public.trip_for($1)", [visit]);
    expect(t.rows[0].active).toBe(true);
    expect(t.rows[0].home_lat).toBeNull();
    expect(t.rows[0].home_lng).toBeNull();
    const own = await call(ayesha, "select * from public.trip_for($1)", [
      visit,
    ]);
    expect(own.rows[0].home_lat).toBe(34.01);
  });
});

describe("family access", () => {
  it("an account whose email is not verified cannot take an invitation", async () => {
    const pending = (
      await call(
        ayesha,
        "select public.invite_family('cousin@example.test','Cousin','','updates') as id",
      )
    ).rows[0].id as string;
    const impostor = await createAccount(db, "patient", "Impostor");
    await db.query(
      `update public.identity_users set email='cousin@example.test',"emailVerified"=false where id=$1`,
      [impostor],
    );
    await expect(
      call(impostor, "select public.accept_family($1)", [pending]),
    ).rejects.toThrow(/not for your account/);
    expect(
      (await call(impostor, "select * from public.family_i_follow()")).rows,
    ).toHaveLength(0);
    await call(ayesha, "select public.remove_family($1)", [pending]);
  });

  it("a follower cannot change the level, remove others or see the family list", async () => {
    await expect(
      call(omar, "select public.set_family_level($1,'care')", [link]),
    ).rejects.toThrow(/Not permitted/);
    expect((await call(omar, "select * from public.my_family()")).rows).toEqual(
      [],
    );
    await expect(
      call(stranger, "select public.remove_family($1)", [link]),
    ).rejects.toThrow(/Not permitted/);
  });

  it("limits invitations so nobody can be flooded with notifications", async () => {
    const spammer = await createAccount(db, "patient", "Spammer");
    for (let i = 0; i < 10; i++) {
      const id = (
        await call(
          spammer,
          "select public.invite_family($1,'Victim','','updates') as id",
          [await email(stranger)],
        )
      ).rows[0].id;
      await call(spammer, "select public.remove_family($1)", [id]);
    }
    await expect(
      call(spammer, "select public.invite_family($1,'Victim','','updates')", [
        await email(stranger),
      ]),
    ).rejects.toThrow(/10 invitations today/);
  });

  it("nothing is shown once the patient's account is closed", async () => {
    await db.query("update public.profiles set active=false where id=$1", [
      ayesha,
    ]);
    try {
      await expect(
        call(omar, "select * from public.family_visits($1)", [ayesha]),
      ).rejects.toThrow(/Not permitted/);
      await expect(
        call(omar, "select * from public.trip_for($1)", [visit]),
      ).rejects.toThrow(/Not permitted/);
    } finally {
      await db.query("update public.profiles set active=true where id=$1", [
        ayesha,
      ]);
    }
  });
});

describe("wellbeing check-ins", () => {
  it("stay private unless shared, and only with the visit's professional", async () => {
    await call(ayesha, "select public.save_wellbeing(2,'Tired today')");
    const seen = async (who: string) =>
      (
        await call(who, "select * from public.patient_wellbeing_for($1)", [
          visit,
        ])
      ).rows.length;
    expect(await seen(sara)).toBe(0);
    await call(ayesha, "select public.set_wellbeing_sharing(true)");
    expect(await seen(sara)).toBe(1);
    expect(await seen(nadia)).toBe(0);
    expect(await seen(omar)).toBe(0);
    expect(await seen(stranger)).toBe(0);
    await expect(
      call(sara, "select public.save_wellbeing(5,'')"),
    ).rejects.toThrow(/Not permitted/);
  });
});

describe("commission and admin tools", () => {
  it("only administrators can change commission or use admin tools", async () => {
    for (const who of [sara, ayesha]) {
      await expect(
        call(
          who,
          "select public.schedule_commission(0,null,'Trying to change it')",
        ),
      ).rejects.toThrow(/Not permitted/);
      await expect(
        call(who, "select * from public.admin_search('Khan')"),
      ).rejects.toThrow(/Not permitted/);
      await expect(
        call(who, "select * from public.admin_erasure_requests()"),
      ).rejects.toThrow(/Not permitted/);
      await expect(
        call(
          who,
          "select public.admin_bulk_support_status(array[gen_random_uuid()],'Resolved')",
        ),
      ).rejects.toThrow(/Not permitted/);
    }
    const id = (
      await call(
        admin,
        "select public.schedule_commission(10,now()+interval '10 days','Covers support costs') as id",
      )
    ).rows[0].id;
    await expect(
      call(sara, "select public.cancel_commission_change($1)", [id]),
    ).rejects.toThrow(/Not permitted/);
    // Professionals see the schedule, but not which administrator set it; patients see none of it.
    const list = await call(sara, "select * from public.commission_schedule()");
    expect(list.rows.every((r) => r.set_by === null)).toBe(true);
    await expect(
      call(ayesha, "select * from public.commission_schedule()"),
    ).rejects.toThrow(/Not permitted/);
    await call(admin, "select public.cancel_commission_change($1)", [id]);
  });
});

describe("photos and data export", () => {
  it("a patient's photo is not shown to professionals or the public", async () => {
    await db.query(
      "insert into private.profile_photos(user_id,image) values($1,decode(repeat('ab',200),'hex'))",
      [ayesha],
    );
    const photo = async (who: string) =>
      (await call(who, "select public.profile_photo($1) as p", [ayesha]))
        .rows[0].p;
    expect(await photo(sara)).toBeNull();
    expect(await photo(omar)).toBeNull();
    expect(await photo(ayesha)).not.toBeNull();
    const anon = await db.transaction(async (tx) => {
      await tx.query("set local role anon");
      return tx.query<{ p: string | null }>(
        "select public.profile_photo($1) as p",
        [ayesha],
      );
    });
    expect(anon.rows[0].p).toBeNull();
  });

  it("the data download holds only the person's own account", async () => {
    const data = JSON.stringify(
      (await call(omar, "select public.my_data_export() as d")).rows[0].d,
    );
    expect(data).toContain(await email(omar));
    expect(data).not.toContain(await email(stranger));
    expect(data).not.toContain("12 Garden Lane");
  });
});
