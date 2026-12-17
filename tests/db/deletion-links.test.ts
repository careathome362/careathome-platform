// Account deletion from the public web page (migration 048).
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import { createHash, randomBytes } from "node:crypto";
import {
  createAccount,
  freshDatabase,
  hoursFromNow,
  seedService,
  verifiedProvider,
} from "./harness";

let db: PGlite;
let service: string;
let sara: string;

const token = () => createHash("sha256").update(randomBytes(32)).digest("hex");
const emailOf = async (id: string) =>
  (
    await db.query<{ email: string }>(
      "select email from public.identity_users where id=$1",
      [id],
    )
  ).rows[0].email;
const request = async (email: string, hash: string) =>
  (
    await db.query<{ ok: boolean }>(
      "select private.request_deletion_link($1,$2) as ok",
      [email, hash],
    )
  ).rows[0].ok;
const confirm = async (hash: string) =>
  (
    await db.query<{ r: string }>(
      "select private.confirm_deletion_link($1) as r",
      [hash],
    )
  ).rows[0].r;

beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(48),
  });
});

describe("deletion links", () => {
  it("closes the account and files an erasure request", async () => {
    const ayesha = await createAccount(db, "patient", "Ayesha Khan");
    const hash = token();
    expect(await request((await emailOf(ayesha)).toUpperCase(), hash)).toBe(
      true,
    );
    expect(await confirm(hash)).toBe("done");
    const p = await db.query<{ active: boolean }>(
      "select active from public.profiles where id=$1",
      [ayesha],
    );
    expect(p.rows[0].active).toBe(false);
    const r = await db.query(
      "select 1 from private.erasure_requests where user_id=$1 and status='Pending'",
      [ayesha],
    );
    expect(r.rows.length).toBe(1);
    // A link works once.
    expect(await confirm(hash)).toBe("invalid");
  });

  it("answers the same for unknown addresses and never for administrators", async () => {
    expect(await request("nobody@careathome.test", token())).toBe(false);
    const admin = await createAccount(db, "admin", "Admin");
    expect(await request(await emailOf(admin), token())).toBe(false);
  });

  it("keeps the account open while a visit is still active", async () => {
    const zara = await createAccount(db, "patient", "Zara Malik");
    const start = hoursFromNow(30);
    await db.query(
      `insert into public.bookings(patient_id,service_id,provider_id,starts_at,ends_at,busy_until,address,area,status,price_minor,currency,request_key,accepted_at)
       values($1,$2,$3,$4,$5,$5,'Synthetic','Peshawar','Confirmed',350000,'PKR',gen_random_uuid(),now())`,
      [
        zara,
        service,
        sara,
        start.toISOString(),
        new Date(start.getTime() + 3600000).toISOString(),
      ],
    );
    const hash = token();
    expect(await request(await emailOf(zara), hash)).toBe(true);
    expect(await confirm(hash)).toBe("active_bookings");
  });

  it("refuses expired links and limits links per hour", async () => {
    const omar = await createAccount(db, "patient", "Omar Farooq");
    const email = await emailOf(omar);
    const first = token();
    expect(await request(email, first)).toBe(true);
    await db.query(
      "update private.deletion_links set expires_at=now()-interval '1 minute' where token_hash=$1",
      [first],
    );
    expect(await confirm(first)).toBe("invalid");
    expect(await request(email, token())).toBe(true);
    expect(await request(email, token())).toBe(true);
    expect(await request(email, token())).toBe(false);
  });
});
