import { randomUUID } from "node:crypto";
import { beforeAll, describe, expect, it } from "vitest";
import type { PGlite } from "@electric-sql/pglite";
import {
  asUser,
  createAccount,
  freshDatabase,
  hoursFromNow,
  seedService,
} from "./harness";

let db: PGlite;
let service: string;
beforeAll(async () => {
  db = await freshDatabase();
  service = await seedService(db);
});

describe("database foundation on in-memory Postgres", () => {
  it("applies every migration", async () => {
    const tables = await db.query<{ bookings: string | null }>(
      "select to_regclass('public.bookings')::text as bookings",
    );
    expect(tables.rows[0].bookings).toBe("bookings");
    const limit = await db.query<{ limit: number }>(
      "select private.admin_limit() as limit",
    );
    expect(limit.rows[0].limit).toBe(3);
  });

  it("a request without a professional waits for the care team", async () => {
    const patient = await createAccount(db, "patient", "Ayesha Khan");
    const id = await asUser(db, patient, async (tx) => {
      const result = await tx.query<{ id: string }>(
        "select public.request_booking($1,$2,$3,$4,$5) as id",
        [
          service,
          hoursFromNow(48).toISOString(),
          "Synthetic address 1",
          "Peshawar",
          randomUUID(),
        ],
      );
      return result.rows[0].id;
    });
    const status = await db.query<{ status: string }>(
      "select status from public.bookings where id=$1",
      [id],
    );
    expect(status.rows[0].status).toBe("Pending Assignment");
  });
});
