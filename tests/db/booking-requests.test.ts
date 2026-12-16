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
let service: string;
let provider: string;
let patient: string;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  provider = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-1),
    availableTo: hoursFromNow(24 * 30),
  });
  patient = await createAccount(db, "patient", "Ayesha Khan");
});

async function request(opts: {
  start: Date;
  provider?: string | null;
  area?: string;
  key?: string;
}): Promise<string> {
  return asUser(db, patient, async (tx) => {
    const result = await tx.query<{ id: string }>(
      "select public.request_booking($1,$2,$3,$4,$5,$6) as id",
      [
        service,
        opts.start.toISOString(),
        "Synthetic address 1",
        opts.area ?? "Peshawar",
        opts.key ?? randomUUID(),
        opts.provider ?? null,
      ],
    );
    return result.rows[0].id;
  });
}

async function booking(id: string) {
  const result = await db.query<{
    status: string;
    provider_id: string | null;
    respond_by: Date | null;
  }>("select status,provider_id,respond_by from public.bookings where id=$1", [
    id,
  ]);
  return result.rows[0];
}

describe("booking requests with a chosen professional", () => {
  it("request with an eligible professional is Pending for them", async () => {
    const start = hoursFromNow(48);
    const row = await booking(await request({ start, provider }));
    expect(row.status).toBe("Requested");
    expect(row.provider_id).toBe(provider);
    // Migration 032: a private request is open for up to an hour (or until an hour before the visit).
    const expected = Math.min(
      hoursFromNow(1).getTime(),
      start.getTime() - 3600000,
    );
    expect(
      Math.abs(new Date(row.respond_by!).getTime() - expected),
    ).toBeLessThan(60000);
  });

  it("request without a professional goes straight to the care team queue", async () => {
    const row = await booking(await request({ start: hoursFromNow(50) }));
    expect(row.status).toBe("Pending Assignment");
    expect(row.provider_id).toBeNull();
    expect(row.respond_by).toBeNull();
  });

  it("ineligible professional is refused", async () => {
    const key = randomUUID();
    await expect(
      request({ start: hoursFromNow(52), provider, area: "Lahore", key }),
    ).rejects.toThrow("Professional unavailable");
    const rows = await db.query(
      "select id from public.bookings where request_key=$1",
      [key],
    );
    expect(rows.rows).toHaveLength(0);
  });

  it("a private request needs 2 hours' notice (urgent visits later today work)", async () => {
    await expect(
      request({ start: hoursFromNow(1.5), provider }),
    ).rejects.toThrow("Visit too soon for offers");
    expect(
      (await booking(await request({ start: hoursFromNow(10), provider })))
        .status,
    ).toBe("Requested");
  });

  it("a care-team request inside the notice period is refused too", async () => {
    await expect(request({ start: hoursFromNow(10) })).rejects.toThrow(
      "Visit too soon for a decision",
    );
  });

  it("idempotent retry returns the same booking", async () => {
    const key = randomUUID();
    const start = hoursFromNow(54);
    const first = await request({ start, provider, key });
    const second = await request({ start, provider, key });
    expect(second).toBe(first);
    const rows = await db.query(
      "select id from public.bookings where request_key=$1",
      [key],
    );
    expect(rows.rows).toHaveLength(1);
  });

  it("older five-argument call still works", async () => {
    const id = await asUser(db, patient, async (tx) => {
      const result = await tx.query<{ id: string }>(
        `select public.request_booking(p_service=>$1,p_start=>$2,p_address=>$3,p_area=>$4,p_request_key=>$5) as id`,
        [
          service,
          hoursFromNow(56).toISOString(),
          "Synthetic address 2",
          "Peshawar",
          randomUUID(),
        ],
      );
      return result.rows[0].id;
    });
    expect((await booking(id)).status).toBe("Pending Assignment");
  });

  it("Confirmed without acceptance is impossible", async () => {
    const id = await request({ start: hoursFromNow(58), provider });
    await expect(
      db.query(
        "update public.bookings set status='Confirmed', accepted_at=null where id=$1",
        [id],
      ),
    ).rejects.toThrow("bookings_confirmed_needs_acceptance");
  });
});

describe("existing visits when the migration is applied", () => {
  let older: PGlite;
  let visit: string;
  let olderProvider: string;
  beforeAll(async () => {
    older = await freshDatabase({ through: "018_admin_limit.sql" });
    const svc = await seedService(older);
    olderProvider = await verifiedProvider(older, {
      name: "Hina Malik",
      area: "Peshawar",
      serviceId: svc,
      availableFrom: hoursFromNow(-1),
      availableTo: hoursFromNow(24 * 30),
    });
    const owner = await createAccount(older, "patient", "Bilal Shah");
    const start = hoursFromNow(72);
    const inserted = await older.query<{ id: string }>(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key)
       values($1,$2,$3,$4,$5,$5,'Synthetic address 3','Peshawar','Confirmed',350000,'PKR',gen_random_uuid()) returning id`,
      [
        owner,
        svc,
        olderProvider,
        start.toISOString(),
        new Date(start.getTime() + 3600000).toISOString(),
      ],
    );
    visit = inserted.rows[0].id;
    await older.query(
      `insert into public.booking_history(booking_id,old_status,new_status,new_provider,actor,reason,created_at)
       values($1,'Pending Assignment','Confirmed',$2,$3,'Synthetic assignment',now()-interval '2 days')`,
      [visit, olderProvider, owner],
    );
    await applyMigrations(older, { after: "018_admin_limit.sql" });
  });

  it("existing confirmed visits are marked accepted at their confirmation time", async () => {
    const result = await older.query<{
      accepted_at: Date | null;
      confirmed: Date;
    }>(
      `select b.accepted_at,(select min(created_at) from public.booking_history h where h.booking_id=b.id and h.new_status='Confirmed') as confirmed
       from public.bookings b where b.id=$1`,
      [visit],
    );
    expect(result.rows[0].accepted_at).not.toBeNull();
    expect(new Date(result.rows[0].accepted_at!).getTime()).toBe(
      new Date(result.rows[0].confirmed).getTime(),
    );
  });

  it("existing confirmed visits keep their professional's access", async () => {
    const seen = await asUser(older, olderProvider, (tx) =>
      tx.query("select id from public.bookings where id=$1", [visit]),
    );
    expect(seen.rows).toHaveLength(1);
  });
});
