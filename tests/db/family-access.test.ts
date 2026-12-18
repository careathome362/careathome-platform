// Family access (B9): a patient invites family by email; followers see visits (and notes at the
// "care" level) but nothing else, and the patient can change or remove access at any time.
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
let service: string, sara: string, ayesha: string, omar: string;
let stranger: string, visit: string;
const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const email = async (id: string) =>
  (
    await db.query<{ email: string }>(
      "select email from public.identity_users where id=$1",
      [id],
    )
  ).rows[0].email;
const titles = async (user: string) =>
  (
    await db.query<{ title: string }>(
      "select title from public.notifications where user_id=$1",
      [user],
    )
  ).rows.map((r) => r.title);

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 60),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  omar = await createAccount(db, "patient", "Omar Khan");
  stranger = await createAccount(db, "patient", "Someone Else");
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
});

describe("family access", () => {
  let link: string;
  it("invites by email and the family member accepts", async () => {
    const r = await call(
      ayesha,
      "select public.invite_family($1,'Omar Khan','Son','updates') as id",
      [(await email(omar)).toUpperCase()],
    );
    link = r.rows[0].id as string;
    expect(await titles(omar)).toContain(
      "Ayesha Khan invited you to follow their care",
    );
    const waiting = await call(omar, "select * from public.family_i_follow()");
    expect(waiting.rows).toHaveLength(1);
    expect(waiting.rows[0].accepted).toBe(false);
    // Nobody else can accept it, and nothing is visible before accepting.
    await expect(
      call(stranger, "select public.accept_family($1)", [link]),
    ).rejects.toThrow(/not for your account/);
    await expect(
      call(omar, "select * from public.family_visits($1)", [ayesha]),
    ).rejects.toThrow(/Not permitted/);
    await call(omar, "select public.accept_family($1)", [link]);
    expect(await titles(ayesha)).toContain(
      "Omar Khan accepted your family invitation",
    );
  });

  it("shows visits but not addresses, and notes only at the care level", async () => {
    const v = await call(omar, "select * from public.family_visits($1)", [
      ayesha,
    ]);
    expect(v.rows).toHaveLength(1);
    expect(v.rows[0]).not.toHaveProperty("address");
    expect(v.rows[0].area).toBe("Peshawar");
    await expect(
      call(omar, "select * from public.family_notes($1)", [ayesha]),
    ).rejects.toThrow(/Not permitted/);
    await call(ayesha, "select public.set_family_level($1,'care')", [link]);
    await expect(
      call(omar, "select * from public.family_notes($1)", [ayesha]),
    ).resolves.toBeDefined();
    // Bookings, payments and chats stay closed to family members.
    const own = await call(
      omar,
      "select count(*)::int as n from public.bookings",
    );
    expect(own.rows[0].n).toBe(0);
  });

  it("tells followers when the visit is confirmed", async () => {
    await call(sara, "select public.accept_booking($1)", [visit]);
    expect(await titles(omar)).toContain("Ayesha's visit is confirmed");
  });

  it("refuses strangers, self-invites, duplicates and a sixth person", async () => {
    await expect(
      call(stranger, "select * from public.family_visits($1)", [ayesha]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(omar, "select public.set_family_level($1,'updates')", [link]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(ayesha, "select public.invite_family($1,'Me','','updates')", [
        await email(ayesha),
      ]),
    ).rejects.toThrow(/yourself/);
    await expect(
      call(ayesha, "select public.invite_family($1,'Omar','','updates')", [
        await email(omar),
      ]),
    ).rejects.toThrow(/already invited/);
    for (let i = 0; i < 4; i++)
      await call(
        ayesha,
        "select public.invite_family($1,'Relative','','updates')",
        [`relative${i}@example.test`],
      );
    await expect(
      call(ayesha, "select public.invite_family($1,'One more','','updates')", [
        "extra@example.test",
      ]),
    ).rejects.toThrow(/up to 5/);
  });

  it("ends access at once when the patient removes someone", async () => {
    await call(ayesha, "select public.remove_family($1)", [link]);
    await expect(
      call(omar, "select * from public.family_visits($1)", [ayesha]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(omar, "select * from public.trip_for($1)", [visit]),
    ).rejects.toThrow(/Not permitted/);
    const audit = await db.query<{ action: string }>(
      "select action from public.audit_log where target=$1 order by created_at",
      [link],
    );
    expect(audit.rows.map((r) => r.action)).toEqual([
      "family.invited",
      "family.accepted",
      "family.level:care",
      "family.removed",
    ]);
  });
});
