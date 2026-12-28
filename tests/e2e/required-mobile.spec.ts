import { test, expect, type Page } from "@playwright/test";
import { fillEmailCode, otpTestPool } from "./otp-helpers";
test.use({ trace: "off" });

/**
 * Required mobile number (migration 061, supervisor-approved): everyone gives an active number with
 * their email; the code goes by email only; an email or number already in use opens no new account.
 * 0399… numbers are not a real mobile range.
 */
const password = "SyntheticOnlyPass123!";
const number = () =>
  "0399" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0");
const stored = (typed: string) => "+92" + typed.slice(1);

async function signUp(page: Page, email: string, phone: string) {
  await page.goto("/auth?mode=register");
  await page.getByLabel("Full name").fill("Mobile Patient");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Your active mobile number").fill(phone);
  await page.getByLabel(/call me on this number/).check();
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByLabel(/privacy notice/).check();
  await page.getByRole("button", { name: "Create account" }).click();
}
async function enterCode(page: Page, email: string) {
  const pool = otpTestPool();
  try {
    const form = page.locator("form").filter({
      has: page.getByRole("button", {
        name: "Verify and continue",
        exact: true,
      }),
    });
    await fillEmailCode(form, pool, email);
    await form
      .getByRole("button", { name: "Verify and continue", exact: true })
      .click();
  } finally {
    await pool.end();
  }
}

test("a new patient gives email and active number; neither can open a second account", async ({
  page,
}) => {
  const email = `otp-ui-mobile-${Date.now()}@careathome.test`;
  const phone = number();
  await signUp(page, email, phone);
  await expect(page).toHaveURL(/\/auth\/email-code$/);
  await enterCode(page, email);
  await expect(page).toHaveURL(/\/dashboard$/);
  const pool = otpTestPool();
  try {
    const row = (
      await pool.query(
        'select "phoneNumber","phoneConsentAt" from public.identity_users where lower(email)=$1',
        [email],
      )
    ).rows[0];
    expect(row.phoneNumber).toBe(stored(phone));
    expect(row.phoneConsentAt).not.toBeNull();
  } finally {
    await pool.end();
  }
  await page.goto("/dashboard/settings");
  await expect(
    page.getByText(
      "Current number: " + phone.slice(0, 4) + " " + phone.slice(4),
    ),
  ).toBeVisible();

  // Same number, new email: refused. Same email, new number: refused. Neither says which.
  await page.context().clearCookies();
  await signUp(page, `otp-ui-other-${Date.now()}@careathome.test`, phone);
  await expect(
    page.getByText(/An account already uses this email or mobile number/),
  ).toBeVisible();
  await signUp(page, email, number());
  await expect(
    page.getByText(/An account already uses this email or mobile number/),
  ).toBeVisible();
});

test("an account without a number is asked for one before the workspace opens", async ({
  page,
}) => {
  const email = `otp-ui-old-${Date.now()}@careathome.test`;
  await signUp(page, email, number());
  await expect(page).toHaveURL(/\/auth\/email-code$/);
  const pool = otpTestPool();
  try {
    // Stand in for an account made before numbers were required.
    await pool.query(
      'update public.identity_users set "phoneNumber"=null,"phoneConsentAt"=null where lower(email)=$1',
      [email],
    );
  } finally {
    await pool.end();
  }
  await enterCode(page, email);
  await expect(page).toHaveURL(/\/auth\/mobile$/);
  await expect(
    page.getByRole("heading", { name: "Add your active mobile number" }),
  ).toBeVisible();
  await page.goto("/dashboard/bookings");
  await expect(page).toHaveURL(/\/auth\/mobile$/);
  const phone = number();
  await page.getByLabel("Your active mobile number").fill(phone);
  await page.getByLabel(/call me on this number/).check();
  await page.getByRole("button", { name: "Save and continue" }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
});
