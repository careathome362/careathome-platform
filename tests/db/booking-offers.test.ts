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
let admin: string;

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
  admin = await createAccount(db, "admin", "Demo Administrator");
});

const call = (user: string, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
async function request(start: Date, provider: string | null = null) {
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
const offer = (id: string, provider: string) =>
  call(admin, "select public.assign_booking($1,$2,$3)", [
    id,
    provider,
    "Synthetic offer",
  ]);
const accept = (provider: string, id: string) =>
  call(provider, "select public.accept_booking($1)", [id]);
const decline = (provider: string, id: string) =>
  call(provider, "select public.decline_booking($1,$2)", [
    id,
    "Outside my area",
  ]);
const choose = (id: string, provider: string) =>
  call(ayesha, "select public.choose_provider($1,$2)", [id, provider]);
async function booking(id: string) {
  const result = await db.query<{
    status: string;
    provider_id: string | null;
    accepted_at: Date | null;
    respond_by: Date | null;
  }>(
    "select status,provider_id,accepted_at,respond_by from public.bookings where id=$1",
    [id],
  );
  return result.rows[0];
}
const near = (actual: Date | null, expected: Date) =>
  Math.abs(new Date(actual!).getTime() - expected.getTime()) < 60000;

describe("administrator offers and patient re-choice", () => {
  it("admin offer waits for acceptance", async () => {
    const id = await request(hoursFromNow(48));
    await offer(id, sara);
    const offered = await booking(id);
    expect(offered.status).toBe("Requested");
    expect(offered.provider_id).toBe(sara);
    expect(offered.accepted_at).toBeNull();
    expect(offered.respond_by).not.toBeNull();
    await accept(sara, id);
    expect((await booking(id)).status).toBe("Confirmed");
  });

  it("admin cannot offer to someone who declined", async () => {
    const id = await request(hoursFromNow(60), sara);
    await decline(sara, id);
    await expect(offer(id, sara)).rejects.toThrow(
      "This professional already declined this visit",
    );
  });

  it("admin can re-offer an unanswered request", async () => {
    const id = await request(hoursFromNow(72), sara);
    await db.query(
      "update public.bookings set respond_by=now()-interval '1 minute' where id=$1",
      [id],
    );
    await offer(id, hina);
    const row = await booking(id);
    expect(row.status).toBe("Requested");
    expect(row.provider_id).toBe(hina);
  });

  it("late offer is refused", async () => {
    const id = await request(hoursFromNow(48));
    // Time passes: the visit is now five hours away.
    await db.query(
      "update public.bookings set starts_at=now()+interval '5 hours',ends_at=now()+interval '6 hours',busy_until=now()+interval '6.5 hours' where id=$1",
      [id],
    );
    await expect(offer(id, sara)).rejects.toThrow(
      "Visit too soon for a decision",
    );
  });

  it("rescheduling a visit that is not yet accepted keeps the notice period", async () => {
    const id = await request(hoursFromNow(150));
    await expect(
      call(ayesha, "select public.reschedule_booking($1,$2,$3)", [
        id,
        hoursFromNow(8).toISOString(),
        "Sooner please",
      ]),
    ).rejects.toThrow("Visit too soon for a decision");
  });

  it("patient chooses another professional after a decline", async () => {
    const id = await request(hoursFromNow(84), sara);
    await decline(sara, id);
    await choose(id, hina);
    const row = await booking(id);
    expect(row.status).toBe("Requested");
    expect(row.provider_id).toBe(hina);
    const again = await request(hoursFromNow(96), sara);
    await decline(sara, again);
    await expect(choose(again, sara)).rejects.toThrow(
      "This professional already declined this visit",
    );
  });

  it("reschedule keeps an available professional and moves the deadline", async () => {
    const id = await request(hoursFromNow(200), sara);
    const start = hoursFromNow(30);
    await call(ayesha, "select public.reschedule_booking($1,$2,$3)", [
      id,
      start.toISOString(),
      "Earlier suits me",
    ]);
    const row = await booking(id);
    expect(row.provider_id).toBe(sara);
    expect(near(row.respond_by, new Date(start.getTime() - 12 * 3600000))).toBe(
      true,
    );
  });

  it("reschedule to an unavailable time sends the request to the queue", async () => {
    const id = await request(hoursFromNow(210), sara);
    await call(ayesha, "select public.reschedule_booking($1,$2,$3)", [
      id,
      hoursFromNow(24 * 40).toISOString(),
      "Later suits me",
    ]);
    const row = await booking(id);
    expect(row.status).toBe("Pending Assignment");
    expect(row.provider_id).toBeNull();
    const open = await call(
      sara,
      "select * from public.provider_requests($1)",
      [id],
    );
    expect(open.rows).toHaveLength(0);
  });

  it("expiry moves overdue requests and reports the count", async () => {
    const id = await request(hoursFromNow(220), sara);
    await db.query(
      "update public.bookings set respond_by=now()-interval '1 minute' where id=$1",
      [id],
    );
    const overdue = await db.query<{ n: number }>(
      "select count(*)::int as n from public.bookings where status='Requested' and accepted_at is null and respond_by<now()",
    );
    const moved = await call(
      admin,
      "select public.expire_overdue_requests() as n",
    );
    expect(moved.rows[0].n).toBe(overdue.rows[0].n);
    expect((await booking(id)).status).toBe("Pending Assignment");
    const last = await db.query<{ reason: string; old_provider: string }>(
      "select reason,old_provider from public.booking_history where booking_id=$1 order by id desc limit 1",
      [id],
    );
    expect(last.rows[0]).toEqual({
      reason: "No reply by deadline",
      old_provider: sara,
    });
  });

  it("suspending a professional releases their open requests", async () => {
    const zara = await verifiedProvider(db, {
      name: "Zara Noor",
      area: "Peshawar",
      serviceId: service,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 30),
    });
    const id = await request(hoursFromNow(230), zara);
    await call(admin, "select public.verify_provider($1,'Suspended',$2)", [
      zara,
      "Synthetic suspension",
    ]);
    const row = await booking(id);
    expect(row.status).toBe("Pending Assignment");
    expect(row.provider_id).toBeNull();
  });

  it("settings keep the old six-argument call and validate the new fields", async () => {
    await call(
      admin,
      "select public.save_settings(p_timezone=>'Asia/Karachi',p_currency=>'PKR',p_buffer=>30,p_cutoff=>24,p_expiry=>true,p_mfa=>false)",
    );
    const kept = await db.query(
      "select decision_window_hours,decision_lead_hours from public.settings",
    );
    expect(kept.rows[0]).toEqual({
      decision_window_hours: 24,
      decision_lead_hours: 12,
    });
    await call(
      admin,
      "select public.save_settings('Asia/Karachi','PKR',30,24,true,false,36,6)",
    );
    const changed = await db.query(
      "select decision_window_hours,decision_lead_hours from public.settings",
    );
    expect(changed.rows[0]).toEqual({
      decision_window_hours: 36,
      decision_lead_hours: 6,
    });
    await expect(
      call(
        admin,
        "select public.save_settings('Asia/Karachi','PKR',30,24,true,false,0,6)",
      ),
    ).rejects.toThrow();
    await call(
      admin,
      "select public.save_settings('Asia/Karachi','PKR',30,24,true,false,24,12)",
    );
  });
});
