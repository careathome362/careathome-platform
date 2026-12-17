import { test, expect, type Page } from "@playwright/test";
import { randomBytes } from "node:crypto";
import { readFile } from "node:fs/promises";
import {
  fillEmailCode,
  finishSyntheticSignIn,
  otpTestPool,
  verifyEmailGate,
} from "./otp-helpers";
import { demoPassword } from "./demo-passwords";

// Synthetic credentials must not be retained in traces.
test.use({ trace: "off", actionTimeout: 20000 });

async function signInDemo(page: Page, role: "patient" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("a patient downloads a copy of their data", async ({ page }) => {
  test.setTimeout(150000);
  await signInDemo(page, "patient");
  await page.goto("/dashboard/settings");
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download my data" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(
    /^careathome-my-data-\d{4}-\d{2}-\d{2}\.json$/,
  );
  const data = JSON.parse(await readFile((await download.path())!, "utf8"));
  expect(data.account.role).toBe("patient");
  expect(Array.isArray(data.visits)).toBe(true);
  expect(JSON.stringify(data)).not.toMatch(/password|token_hash|code_hash/);

  // A second download straight away is refused politely.
  await page.goto("/dashboard/settings");
  await page.getByRole("button", { name: "Download my data" }).click();
  await expect(page.getByText(/wait a few minutes/)).toBeVisible();

  // Another site cannot start a download in the patient's name.
  const forged = await page.request.post("/api/account/export", {
    headers: { "sec-fetch-site": "cross-site" },
  });
  expect(forged.status()).toBe(403);
});

test("closing with deletion creates a request an administrator carries out", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(300000);
  const pool = otpTestPool();
  const email = `security-ui-erasure-${randomBytes(6).toString("hex")}@careathome.test`;
  const password = randomBytes(24).toString("hex");
  try {
    const signup = await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: {
        email,
        password,
        name: "Synthetic erasure review",
        accountType: "patient",
      },
    });
    expect(signup.status()).toBe(200);
    const userId = (await signup.json()).user.id as string;
    const signin = await page.request.post("/api/auth/sign-in/email", {
      headers: { origin: baseURL! },
      data: { email, password },
    });
    expect(signin.status()).toBe(200);
    await verifyEmailGate(page, pool, email);

    await page.goto("/dashboard/settings");
    await page.getByText("Review account closure").click();
    const form = page.locator("form").filter({
      has: page.getByRole("button", { name: "Close my account" }),
    });
    await form.getByLabel("Current password", { exact: true }).fill(password);
    await form
      .getByLabel("I understand that my access will be disabled.")
      .check();
    await form.getByLabel(/Also delete my personal details/).check();
    await fillEmailCode(form, pool, email);
    await form.getByRole("button", { name: "Close my account" }).click();
    await expect(page).toHaveURL(/\/auth\?message=Account%20closed/);

    const admin = await browser.newPage({ baseURL });
    await signInDemo(admin, "admin");
    await admin.goto("/dashboard/privacy");
    const row = admin.locator(".privacy-list li").filter({
      hasText: "Synthetic erasure review",
    });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: "Delete personal details" }).click();
    await admin.getByRole("button", { name: "Delete now" }).click();
    await expect(admin.getByText(/Personal details deleted/)).toBeVisible();

    const after = await pool.query(
      "select name,email from public.identity_users where id=$1",
      [userId],
    );
    expect(after.rows[0].name).toBe("Deleted account");
    expect(after.rows[0].email).toMatch(/@deleted\.invalid$/);
    await admin.close();
  } finally {
    await pool.end();
  }
});
