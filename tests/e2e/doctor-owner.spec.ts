import { finishSyntheticSignIn } from "./otp-helpers";
import { test, expect, type Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import { Pool } from "pg";
// @ts-expect-error Operational script is intentionally executable JavaScript.
import { assertApprovedTarget } from "../../scripts/neon-approved-target.mjs";
test.use({ trace: "off" });

/** Optional SRS roles (2.3, UC-09, UC-17): a patient shares a reviewed report with a doctor; the owner sees totals only. */
function migrationPool() {
  process.loadEnvFile(".env.neon");
  const url = new URL(process.env.DATABASE_MIGRATION_URL!);
  assertApprovedTarget(url);
  url.search = "";
  const local =
    process.env.LOCAL_REVIEW_DATABASE === "1" &&
    ["127.0.0.1", "localhost"].includes(url.hostname);
  return new Pool({
    connectionString: url.toString(),
    ssl: local ? false : { rejectUnauthorized: true },
  });
}

async function signIn(page: Page, email: string, password: string) {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
}

test("a patient shares a reviewed report with a doctor, and the owner sees only totals", async ({
  browser,
}) => {
  const suffix = randomUUID().slice(0, 8),
    password = "Synthetic-" + randomUUID();
  const emails = {
    patient: `patient-doctor-ui-${suffix}@careathome.test`,
    doctor: `doctor-ui-${suffix}@careathome.test`,
    owner: `owner-ui-${suffix}@careathome.test`,
  };
  const pages: Record<string, Page> = {};
  const ids: Record<string, string> = {};
  for (const [role, email] of Object.entries(emails)) {
    pages[role] = await (await browser.newContext()).newPage();
    const r = await pages[role].request.post("/api/auth/sign-up/email", {
      data: {
        email,
        password,
        name: role === "doctor" ? "Dr Synthetic" : "Synthetic " + role,
        accountType: "patient",
      },
    });
    expect(r.ok()).toBeTruthy();
    ids[role] = (await r.json()).user.id;
  }
  const pool = migrationPool();
  let report: string;
  try {
    await pool.query("update public.profiles set role='doctor' where id=$1", [
      ids.doctor,
    ]);
    await pool.query("update public.profiles set role='owner' where id=$1", [
      ids.owner,
    ]);
    report = (
      await pool.query(
        `insert into public.reports(patient_id,creator,period_start,period_end,title,summary,source_records,reviewed_at)
         values($1,$1,current_date-7,current_date,'Synthetic care journey','DEMO / TEMPLATE SUMMARY. Two visits recorded.','[]',now()) returning id`,
        [ids.patient],
      )
    ).rows[0].id;
  } finally {
    await pool.end();
  }

  // The patient shares the reviewed report with the doctor's address.
  const patient = pages.patient;
  await signIn(patient, emails.patient, password);
  await patient.goto("/dashboard/reports?report=" + report);
  const share = patient.locator("#doctor");
  await share.getByLabel("Doctor's email address").fill(emails.doctor);
  await share.getByRole("button", { name: "Share with doctor" }).click();
  await expect(patient.getByRole("status")).toContainText("Changes saved");
  await patient.goto("/dashboard/reports?report=" + report);
  await expect(patient.locator("#doctor")).toContainText("opened: not yet");

  // The doctor starts on the shared list and can open the report; visits stay out of reach.
  const doctor = pages.doctor;
  await signIn(doctor, emails.doctor, password);
  await expect(doctor.getByRole("heading", { level: 1 })).toContainText(
    "Reports shared with you",
  );
  await doctor
    .getByRole("link", { name: /Synthetic patient · Synthetic care journey/ })
    .click();
  await expect(doctor.getByText("Two visits recorded.")).toBeVisible();
  await doctor.goto("/dashboard/bookings");
  await expect(doctor.getByText("This page isn’t available.")).toBeVisible();

  // The patient now sees when it was opened, and can stop sharing.
  await patient.goto("/dashboard/reports?report=" + report);
  await expect(patient.locator("#doctor")).not.toContainText("opened: not yet");

  // The owner sees the business overview, without any patient's name.
  const owner = pages.owner;
  await signIn(owner, emails.owner, password);
  await expect(owner.getByRole("heading", { level: 1 })).toContainText(
    "Business overview",
  );
  await expect(owner.getByTestId("business-people")).toBeVisible();
  await expect(owner.locator("main")).not.toContainText("Synthetic patient");
  await owner.goto("/dashboard/reports");
  await expect(owner.getByText("This page isn’t available.")).toBeVisible();
});
