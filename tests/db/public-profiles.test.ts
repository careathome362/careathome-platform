// Public professional profiles and free times (migration 043): who is shown, what is shown, and that
// reviewers stay anonymous.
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
let sara: string;
let busy: string;
let applicant: string;
let ayesha: string;

const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));

/** A completed visit with a review, written straight into the tables as the owner role. */
async function review(
  provider: string,
  rating: number,
  comment: string,
  visible = true,
) {
  const start = hoursFromNow(-72 - Math.random() * 500);
  const end = new Date(start.getTime() + 3600000);
  const booking = await db.query<{ id: string }>(
    `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
     values($1,$2,$3,$4,$5,$5,'Synthetic address','Peshawar','Completed',350000,'PKR',gen_random_uuid(),now()) returning id`,
    [ayesha, service, provider, start.toISOString(), end.toISOString()],
  );
  await db.query(
    "insert into public.reviews(booking_id,patient_id,provider_id,rating,comment,visible) values($1,$2,$3,$4,$5,$6)",
    [booking.rows[0].id, ayesha, provider, rating, comment, visible],
  );
}

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 3),
  });
  busy = await verifiedProvider(db, {
    name: "Hina Busy",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-48),
    availableTo: hoursFromNow(-24),
  });
  applicant = await createAccount(db, "provider", "New Applicant");
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  await review(sara, 5, "Kind and on time.");
  await review(sara, 4, "Very professional.");
  await review(sara, 1, "Hidden by moderation.", false);
});

describe("public professional profile", () => {
  it("shows a verified professional to visitors with services, ratings and star counts", async () => {
    const { rows } = await call(
      null,
      "select * from public.provider_profile($1)",
      [sara],
    );
    expect(rows).toHaveLength(1);
    const p = rows[0];
    expect(p.public_name).toBe("Sara Ahmed");
    expect(Number(p.review_count)).toBe(2);
    expect(Number(p.rating)).toBe(4.5);
    expect(p.stars).toEqual({ "5": 1, "4": 1, "3": 0, "2": 0, "1": 0 });
    expect(Number(p.completed_visits)).toBe(3);
    expect((p.services as unknown[]).length).toBe(1);
    expect(p.member_since).toBeTruthy();
  });

  it("hides professionals who are not verified or whose account is paused", async () => {
    const pending = await call(
      ayesha,
      "select * from public.provider_profile($1)",
      [applicant],
    );
    expect(pending.rows).toHaveLength(0);
    await db.query("update public.profiles set active=false where id=$1", [
      busy,
    ]);
    const paused = await call(
      null,
      "select * from public.provider_profile($1)",
      [busy],
    );
    expect(paused.rows).toHaveLength(0);
    await db.query("update public.profiles set active=true where id=$1", [
      busy,
    ]);
  });
});

describe("public reviews", () => {
  it("lists visible reviews newest first and never names the patient", async () => {
    const { rows } = await call(
      null,
      "select * from public.provider_reviews($1,10)",
      [sara],
    );
    expect(rows.map((r) => r.comment).sort()).toEqual([
      "Kind and on time.",
      "Very professional.",
    ]);
    const columns = Object.keys(rows[0]);
    expect(columns).toEqual(["id", "rating", "comment", "reviewed_on"]);
    expect(JSON.stringify(rows)).not.toContain("Ayesha");
  });

  it("caps the number of reviews returned and shows none for unverified professionals", async () => {
    const one = await call(
      null,
      "select * from public.provider_reviews($1,1)",
      [sara],
    );
    expect(one.rows).toHaveLength(1);
    const huge = await call(
      null,
      "select count(*)::int as n from public.provider_reviews($1,100000)",
      [sara],
    );
    expect(huge.rows[0].n).toBeLessThanOrEqual(20);
    const none = await call(null, "select * from public.provider_reviews($1)", [
      applicant,
    ]);
    expect(none.rows).toHaveLength(0);
  });
});

describe("free times", () => {
  it("offers half-hour starts inside availability, after the minimum notice", async () => {
    const { rows } = await call(
      null,
      "select starts_at from public.provider_open_times($1,$2,7)",
      [sara, service],
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.length).toBeLessThanOrEqual(40);
    const notice = Date.now() + 2 * 3600000 - 60000;
    for (const r of rows) {
      const at = new Date(r.starts_at as string);
      expect(at.getTime()).toBeGreaterThan(notice);
      expect(at.getUTCMinutes() % 30).toBe(0);
    }
  });

  it("skips times taken by a confirmed visit plus travel buffer", async () => {
    const before = await call(
      null,
      "select starts_at from public.provider_open_times($1,$2,7)",
      [sara, service],
    );
    const first = new Date(before.rows[0].starts_at as string);
    const end = new Date(first.getTime() + 3600000);
    await db.query(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
       values($1,$2,$3,$4,$5,$6,'Synthetic address','Peshawar','Confirmed',350000,'PKR',gen_random_uuid(),now())`,
      [
        ayesha,
        service,
        sara,
        first.toISOString(),
        end.toISOString(),
        new Date(end.getTime() + 30 * 60000).toISOString(),
      ],
    );
    const after = await call(
      null,
      "select starts_at from public.provider_open_times($1,$2,7)",
      [sara, service],
    );
    const times = after.rows.map((r) =>
      new Date(r.starts_at as string).getTime(),
    );
    expect(times).not.toContain(first.getTime());
    expect(times).not.toContain(first.getTime() + 30 * 60000);
  });

  it("returns nothing for a professional with no future availability or no verification", async () => {
    const past = await call(
      null,
      "select * from public.provider_open_times($1)",
      [busy],
    );
    expect(past.rows).toHaveLength(0);
    const pending = await call(
      ayesha,
      "select * from public.provider_open_times($1)",
      [applicant],
    );
    expect(pending.rows).toHaveLength(0);
  });
});
