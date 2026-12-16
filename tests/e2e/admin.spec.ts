import { finishSyntheticSignIn } from "./otp-helpers";
import { test, expect } from "@playwright/test";
test.use({ trace: "off" });
import { randomUUID } from "node:crypto";
import { Pool, type PoolClient, type QueryResult } from "pg";
// @ts-expect-error Operational script is intentionally executable JavaScript.
import { assertApprovedTarget } from "../../scripts/neon-approved-target.mjs";
import { withDatabaseIdentity } from "../../src/lib/database/transaction";
import { applicationDatabaseConfig } from "../../src/lib/database/config";

// At most three administrators may be active (migration 018): the test administrator steps down afterwards.
let testAdministrator: string | undefined;
test.afterEach(async () => {
  if (!testAdministrator) return;
  const url = new URL(process.env.DATABASE_MIGRATION_URL!);
  assertApprovedTarget(url);
  url.search = "";
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true },
  });
  try {
    await pool.query("update public.profiles set active=false where id=$1", [
      testAdministrator,
    ]);
  } finally {
    await pool.end();
  }
});

test("administrator sees a persisted request in the offer queue", async ({
  page,
}) => {
  process.loadEnvFile(".env.neon");
  const url = new URL(process.env.DATABASE_MIGRATION_URL!);
  assertApprovedTarget(url);
  url.search = "";
  const pool = new Pool({
    connectionString: url.toString(),
    ssl: { rejectUnauthorized: true },
  });
  const password = "Synthetic-" + randomUUID(),
    suffix = randomUUID().slice(0, 8);
  async function signup(email: string, name: string) {
    const r = await page.request.post("/api/auth/sign-up/email", {
      data: { email, password, name, accountType: "patient" },
    });
    expect(r.ok()).toBeTruthy();
    return (await r.json()).user;
  }
  const administrator = await signup(
    "admin-browser-" + suffix + "@careathome.test",
    "Browser Admin",
  );
  const patient = await signup(
    "patient-admin-test-" + suffix + "@careathome.test",
    "Queue Patient",
  );
  const address = "Synthetic queue fixture " + suffix;
  let booking: string;
  const application = new Pool(applicationDatabaseConfig(process.env));
  try {
    testAdministrator = administrator.id;
    await pool.query("update public.profiles set role='admin' where id=$1", [
      administrator.id,
    ]);
    const result = await withDatabaseIdentity<PoolClient, QueryResult>(
      application,
      { userId: patient.id, assurance: "aal1" },
      (c) =>
        c.query("select public.request_booking($1,$2,$3,'Peshawar',$4) as id", [
          "10000000-0000-4000-8000-000000000001",
          new Date(Date.now() + 96 * 3600000).toISOString(),
          address,
          randomUUID(),
        ]),
    );
    booking = result.rows[0].id;
  } finally {
    await pool.end();
    await application.end();
  }
  await page.goto("/auth");
  await page
    .getByLabel("Email address")
    .fill("admin-browser-" + suffix + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  // The administrator home: greeting, then what needs attention.
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Hello, Browser.",
  );
  await expect(
    page.getByRole("heading", { name: "Needs attention" }),
  ).toBeVisible();
  await page.goto("/dashboard/bookings/" + booking);
  await expect(
    page.getByText("Finding a professional", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Offer to a professional" }),
  ).toBeVisible();
  const verificationPool = new Pool(applicationDatabaseConfig(process.env));
  try {
    const persisted = await withDatabaseIdentity<PoolClient, QueryResult>(
      verificationPool,
      { userId: patient.id, assurance: "aal1" },
      (c) =>
        c.query("select status from public.bookings where id=$1", [booking]),
    );
    expect(persisted.rows[0]?.status).toBe("Pending Assignment");
  } finally {
    await verificationPool.end();
  }
});
