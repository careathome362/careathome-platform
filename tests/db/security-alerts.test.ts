// Security alerts to administrators (migration 049).
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createAccount, freshDatabase } from "./harness";

let db: PGlite;
let admin: string;
let second: string;
let patient: string;

const alertsFor = async (user: string, like: string) =>
  (
    await db.query<{ title: string; body: string }>(
      "select title,body from public.notifications where user_id=$1 and event_key like $2",
      [user, like],
    )
  ).rows;
const audit = (actor: string | null, action: string) =>
  db.query(
    "insert into public.audit_log(actor,action,target) values($1,$2,null)",
    [actor, action],
  );

beforeAll(async () => {
  db = await freshDatabase();
  admin = await createAccount(db, "admin", "Admin One");
  second = await createAccount(db, "admin", "Admin Two");
  patient = await createAccount(db, "patient", "Ayesha Khan");
});

describe("security alerts", () => {
  it("tells every administrator, by notification and email, about a new administrator", async () => {
    await audit(admin, "admin_invitation_created");
    for (const user of [admin, second])
      expect(
        (await alertsFor(user, "security:%")).map((a) => a.title),
      ).toContain("Security: administrator invited");
    expect((await alertsFor(patient, "security:%")).length).toBe(0);
    const emails = await db.query(
      "select 1 from private.email_outbox o join public.notifications n on n.id=o.notification_id where n.event_key like 'security:%'",
    );
    expect(emails.rows.length).toBe(2);
  });

  it("sends one alert an hour for refused sign-ins, however many", async () => {
    for (let i = 0; i < 5; i++)
      await db.query("select private.note_sign_in_throttled()");
    expect((await alertsFor(admin, "security:throttle:%")).length).toBe(1);
  });

  it("flags an unusual burst of personal-data viewing, once", async () => {
    for (let i = 0; i < 45; i++) await audit(second, "registration_viewed");
    const burst = await alertsFor(admin, "security:burst:%");
    expect(burst.length).toBe(1);
    expect(burst[0].body).toContain("Admin Two");
    expect(burst[0].body).toContain("40 times");
  });

  it("stays quiet for everyday actions", async () => {
    const before = (await alertsFor(admin, "security:%")).length;
    await audit(patient, "booking_accepted");
    await audit(patient, "data_export");
    expect((await alertsFor(admin, "security:%")).length).toBe(before);
  });
});
