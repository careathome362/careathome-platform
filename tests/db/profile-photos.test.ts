// Optional professional photos (migration 042): who may add, replace, remove and see them.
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
let sara: string;
let newPro: string;
let ayesha: string;
let admin: string;

/** A minimal RIFF/WEBP container, the only kind the server stores after re-encoding. */
function webp(fill: number, size = 400) {
  const bytes = Buffer.alloc(size, fill);
  bytes.write("RIFF", 0, "ascii");
  bytes.writeUInt32LE(size - 8, 4);
  bytes.write("WEBP", 8, "ascii");
  return bytes.toString("base64");
}
const call = (user: string | null, sql: string, params: unknown[] = []) =>
  asUser(db, user, (tx) => tx.query<Record<string, unknown>>(sql, params));
const photoSeenBy = async (viewer: string | null, owner: string) =>
  (await call(viewer, "select public.profile_photo($1) as p", [owner])).rows[0]
    .p as string | null;

beforeAll(async () => {
  db = await freshDatabase();
  const service = await seedService(db);
  sara = await verifiedProvider(db, {
    name: "Sara Ahmed",
    area: "Peshawar",
    serviceId: service,
    availableFrom: hoursFromNow(-2),
    availableTo: hoursFromNow(24 * 30),
  });
  newPro = await createAccount(db, "provider", "New Applicant");
  ayesha = await createAccount(db, "patient", "Ayesha Khan");
  admin = await createAccount(db, "admin", "Admin");
});

describe("professional profile photos", () => {
  it("lets a professional add a photo that patients and visitors see once verified", async () => {
    await call(sara, "select public.save_profile_photo($1)", [webp(1)]);
    expect(await photoSeenBy(null, sara)).toBe(webp(1));
    expect(await photoSeenBy(ayesha, sara)).toBe(webp(1));
    const has = await call(sara, "select public.has_profile_photo() as h");
    expect(has.rows[0].h).toBe(true);
  });

  it("replaces the photo instead of keeping old copies, and records it in the audit log", async () => {
    await call(sara, "select public.save_profile_photo($1)", [webp(2)]);
    expect(await photoSeenBy(ayesha, sara)).toBe(webp(2));
    const audit = await db.query(
      "select count(*)::int as n from public.audit_log where actor=$1 and action='profile_photo_saved'",
      [sara],
    );
    expect(audit.rows[0]).toEqual({ n: 2 });
  });

  it("keeps an unverified applicant's photo to themselves and administrators", async () => {
    await call(newPro, "select public.save_profile_photo($1)", [webp(3)]);
    expect(await photoSeenBy(newPro, newPro)).toBe(webp(3));
    expect(await photoSeenBy(admin, newPro)).toBe(webp(3));
    expect(await photoSeenBy(ayesha, newPro)).toBeNull();
    expect(await photoSeenBy(null, newPro)).toBeNull();
  });

  it("refuses anything that is not the server's WebP output, and refuses patients", async () => {
    const png = Buffer.alloc(400, 0);
    png.write("\x89PNG", 0, "latin1");
    await expect(
      call(sara, "select public.save_profile_photo($1)", [
        png.toString("base64"),
      ]),
    ).rejects.toThrow(/JPEG, PNG or WebP/);
    await expect(
      call(sara, "select public.save_profile_photo($1)", [webp(1, 300_000)]),
    ).rejects.toThrow();
    await expect(
      call(ayesha, "select public.save_profile_photo($1)", [webp(4)]),
    ).rejects.toThrow(/Not permitted/);
    await expect(
      call(null, "select public.save_profile_photo($1)", [webp(4)]),
    ).rejects.toThrow();
  });

  it("gives no direct table access: the bytes are reachable only through the checked function", async () => {
    await expect(
      call(ayesha, "select * from private.profile_photos"),
    ).rejects.toThrow();
  });

  it("removes a photo so initials show again", async () => {
    await call(sara, "select public.remove_profile_photo()");
    expect(await photoSeenBy(ayesha, sara)).toBeNull();
    const has = await call(sara, "select public.has_profile_photo() as h");
    expect(has.rows[0].h).toBe(false);
  });
});
