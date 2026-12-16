import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  applyMigrations,
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let patient: string;
let provider: string;
let service: string;
let queuedBefore = 0;

/** Runs SQL as the sign-in role the live site uses for scheduled work. */
const asAuthRole = <T>(sql: string, params: unknown[] = []) =>
  db.transaction(async (tx) => {
    await tx.exec("set local role careathome_auth");
    return tx.query<T>(sql, params);
  });
async function book(startHours = 72) {
  const r = await asUser(db, patient, (tx) =>
    tx.query<{ id: string }>(
      "select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5,p_provider=>$6) as id",
      [
        service,
        hoursFromNow(startHours).toISOString(),
        "12 Garden Lane, synthetic",
        "Peshawar",
        randomUUID(),
        provider,
      ],
    ),
  );
  return r.rows[0].id;
}

beforeAll(async () => {
  db = await freshDatabase({ through: "030_payment_simulation_owner.sql" });
  service = await seedService(db);
  provider = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 10),
  });
  patient = await createAccount(db, "patient", "Ayesha Khan");
  await book(); // queued while nothing delivered emails on the live site
  queuedBefore = (
    await db.query<{ n: number }>(
      "select count(*)::int n from private.email_outbox where delivered_at is null",
    )
  ).rows[0].n;
  await applyMigrations(db, { after: "030_payment_simulation_owner.sql" });
});

describe("sending queued notification emails", () => {
  it("never sends emails queued before delivery was switched on", async () => {
    expect(queuedBefore).toBeGreaterThan(0);
    const open = await db.query<{ n: number }>(
      "select count(*)::int n from private.email_outbox where delivered_at is null and attempts<8",
    );
    expect(open.rows[0].n).toBe(0);
    expect(
      (await asAuthRole("select * from public.claim_emails()")).rows,
    ).toEqual([]);
  });

  it("lets the sign-in role claim new emails once, with the recipient's language and the visit", async () => {
    const booking = await book(96);
    const claimed = (
      await asAuthRole<{
        id: string;
        email: string;
        language: string;
        booking_id: string | null;
      }>("select * from public.claim_emails()")
    ).rows;
    expect(claimed.length).toBeGreaterThan(0);
    expect(claimed.every((r) => r.language === "en")).toBe(true);
    expect(claimed.some((r) => r.booking_id === booking)).toBe(true);
    // Claimed rows are locked, so a second worker gets nothing.
    expect(
      (await asAuthRole("select * from public.claim_emails()")).rows,
    ).toEqual([]);
    await asAuthRole("select public.finish_email($1,true)", [claimed[0].id]);
    const row = await db.query<{ delivered: boolean }>(
      "select delivered_at is not null as delivered from private.email_outbox where id=$1",
      [claimed[0].id],
    );
    expect(row.rows[0].delivered).toBe(true);
  });

  it("lets the sign-in role create the daily visit reminders", async () => {
    const booking = await book(20);
    await asUser(db, provider, (tx) =>
      tx.query("select public.accept_booking($1)", [booking]),
    );
    const made = await asAuthRole<{ n: number }>(
      "select public.enqueue_reminders() as n",
    );
    expect(made.rows[0].n).toBeGreaterThanOrEqual(1);
    const titles = await db.query<{ title: string }>(
      "select title from public.notifications where booking_id=$1 and title='Upcoming home visit'",
      [booking],
    );
    expect(titles.rows.length).toBe(2); // the patient and the professional
  });

  it("keeps the queue closed to the app's everyday role and signed-in users", async () => {
    await expect(
      db.transaction(async (tx) => {
        await tx.exec("set local role careathome_app");
        return tx.query("select * from public.claim_emails()");
      }),
    ).rejects.toThrow();
    await expect(
      asUser(db, patient, (tx) =>
        tx.query("select * from public.claim_emails()"),
      ),
    ).rejects.toThrow();
  });
});
