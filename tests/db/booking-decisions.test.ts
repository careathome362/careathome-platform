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
let hina: string;
let ayesha: string;
let bilal: string;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  const window = {
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 30),
  };
  sara = await verifiedProvider(db, { name: "Sara Ahmed", ...window });
  hina = await verifiedProvider(db, { name: "Hina Malik", ...window });
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  bilal = await createAccount(db, "patient", "Bilal Shah");
});

const call = (user: string, sql: string, params: unknown[]) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));

async function request(patient: string, start: Date, provider: string) {
  const result = await call(
    patient,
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
const accept = (provider: string, id: string) =>
  call(provider, "select public.accept_booking($1)", [id]);
const decline = (provider: string, id: string, reason: string) =>
  call(provider, "select public.decline_booking($1,$2)", [id, reason]);
async function booking(id: string) {
  const result = await db.query<{
    status: string;
    provider_id: string | null;
    accepted_at: Date | null;
  }>("select status,provider_id,accepted_at from public.bookings where id=$1", [
    id,
  ]);
  return result.rows[0];
}

describe("professionals decide on requests", () => {
  it("professional sees an open request only through provider_requests", async () => {
    const id = await request(ayesha, hoursFromNow(48), sara);
    const direct = await call(
      sara,
      "select id from public.bookings where id=$1",
      [id],
    );
    expect(direct.rows).toHaveLength(0);
    const open = await call(
      sara,
      "select * from public.provider_requests($1)",
      [id],
    );
    expect(open.rows).toHaveLength(1);
    expect(open.rows[0].area).toBe("Peshawar");
    expect(open.rows[0].patient_label).toBe("Ayesha K.");
    expect(Object.keys(open.rows[0])).not.toContain("address");
  });

  it("accept confirms and reveals the visit", async () => {
    const id = await request(ayesha, hoursFromNow(60), sara);
    await accept(sara, id);
    const row = await booking(id);
    expect(row.status).toBe("Confirmed");
    expect(row.accepted_at).not.toBeNull();
    const direct = await call(
      sara,
      "select address from public.bookings where id=$1",
      [id],
    );
    expect(direct.rows[0].address).toBe("12 Garden Lane, synthetic");
    const history = await call(
      sara,
      "select id from public.booking_history where booking_id=$1",
      [id],
    );
    expect(history.rows.length).toBeGreaterThan(0);
  });

  it("decline records the reason and returns the visit to the queue", async () => {
    const id = await request(ayesha, hoursFromNow(72), sara);
    await decline(sara, id, "Outside my area");
    const row = await booking(id);
    expect(row.status).toBe("Pending Assignment");
    expect(row.provider_id).toBeNull();
    const declines = await db.query(
      "select provider_id from public.booking_declines where booking_id=$1",
      [id],
    );
    expect(declines.rows).toEqual([{ provider_id: sara }]);
    const last = await db.query<{ reason: string }>(
      "select reason from public.booking_history where booking_id=$1 order by id desc limit 1",
      [id],
    );
    expect(last.rows[0].reason.startsWith("Declined:")).toBe(true);
  });

  it("decline needs a reason", async () => {
    const id = await request(ayesha, hoursFromNow(84), sara);
    await expect(decline(sara, id, "  ")).rejects.toThrow("Reason is required");
  });

  it("another professional cannot accept or decline", async () => {
    const id = await request(ayesha, hoursFromNow(96), sara);
    await expect(accept(hina, id)).rejects.toThrow("Request is no longer open");
    await expect(
      decline(hina, id, "Not available at this time"),
    ).rejects.toThrow("Request is no longer open");
  });

  it("accept after the deadline is refused", async () => {
    const id = await request(ayesha, hoursFromNow(108), sara);
    await db.query(
      "update public.bookings set respond_by=now()-interval '1 minute' where id=$1",
      [id],
    );
    await expect(accept(sara, id)).rejects.toThrow("Request is no longer open");
  });

  it("second overlapping accept is refused", async () => {
    const start = hoursFromNow(120);
    const first = await request(ayesha, start, sara);
    const second = await request(
      bilal,
      new Date(start.getTime() + 30 * 60000),
      sara,
    );
    await accept(sara, first);
    await expect(accept(sara, second)).rejects.toThrow(
      "You are no longer available for this visit",
    );
    expect((await booking(second)).status).toBe("Requested");
  });

  it("cancelled request disappears from the professional's list", async () => {
    const id = await request(ayesha, hoursFromNow(132), sara);
    await call(ayesha, "select public.cancel_booking($1,$2)", [
      id,
      "Plans changed",
    ]);
    const open = await call(
      sara,
      "select * from public.provider_requests($1)",
      [id],
    );
    expect(open.rows).toHaveLength(0);
  });
});
