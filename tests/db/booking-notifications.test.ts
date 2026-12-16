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
let sara: string;
let ayesha: string;
let admin: string;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 30),
  });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function request(start: Date, provider: string | null = sara) {
  const result = await call(
    ayesha,
    "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
    [
      service,
      start.toISOString(),
      "12 Garden Lane, synthetic",
      "Peshawar",
      randomUUID(),
      provider,
    ],
  );
  return result.rows[0].id as string;
}
async function titles(user: string, booking: string) {
  const result = await db.query<{ title: string }>(
    "select title from public.notifications where user_id=$1 and booking_id=$2 order by created_at,id",
    [user, booking],
  );
  return result.rows.map((row) => row.title);
}

describe("booking notifications", () => {
  it("a new request tells the professional when to respond and the patient who it went to", async () => {
    const id = await request(hoursFromNow(48));
    expect(await titles(sara, id)).toEqual([
      expect.stringMatching(
        /^New visit request: respond by \w{3} \d{2} \w{3}, \d{2}:\d{2} (AM|PM)$/,
      ),
    ]);
    expect(await titles(ayesha, id)).toEqual(["Request sent to Sara Ahmed"]);
  });

  it("acceptance confirms the visit for both people", async () => {
    const id = await request(hoursFromNow(60));
    await call(sara, "select public.accept_booking($1)", [id]);
    expect((await titles(ayesha, id)).at(-1)).toBe("Your visit is confirmed");
    expect((await titles(sara, id)).at(-1)).toBe("Visit confirmed");
  });

  it("a decline names the professional to the patient and does not notify the decliner", async () => {
    const id = await request(hoursFromNow(72));
    await call(sara, "select public.decline_booking($1,$2)", [
      id,
      "Outside my area",
    ]);
    expect((await titles(ayesha, id)).at(-1)).toBe(
      "Sara Ahmed couldn't take this visit",
    );
    expect(await titles(sara, id)).toHaveLength(1);
  });

  it("an expired request tells the patient and the professional who did not reply", async () => {
    const id = await request(hoursFromNow(84));
    await db.query(
      "update public.bookings set respond_by=now()-interval '1 minute' where id=$1",
      [id],
    );
    await call(admin, "select public.expire_overdue_requests()");
    expect((await titles(ayesha, id)).at(-1)).toBe(
      "No reply yet: your care team is finding a professional",
    );
    expect((await titles(sara, id)).at(-1)).toBe(
      "A visit request expired without a reply",
    );
  });

  it("other changes use the on-screen status names", async () => {
    const id = await request(hoursFromNow(96), null);
    expect(await titles(ayesha, id)).toEqual([
      "Visit update: Finding a professional",
    ]);
    await call(ayesha, "select public.cancel_booking($1,$2)", [
      id,
      "Plans changed",
    ]);
    expect((await titles(ayesha, id)).at(-1)).toBe("Visit update: Cancelled");
  });

  it("no duplicate notification for one history row", async () => {
    const id = await request(hoursFromNow(108));
    await call(sara, "select public.accept_booking($1)", [id]);
    const confirmed = await titles(ayesha, id);
    expect(
      confirmed.filter((title) => title === "Your visit is confirmed"),
    ).toHaveLength(1);
  });
});
