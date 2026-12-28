import { expect, type Page, type Locator } from "@playwright/test";
import { createDecipheriv, createHmac } from "node:crypto";
import { loadEnvFile } from "node:process";
import { Pool } from "pg";
// @ts-expect-error Operational script is intentionally executable JavaScript.
import { assertApprovedTarget } from "../../scripts/neon-approved-target.mjs";
export function otpTestPool() {
  loadEnvFile(".env.neon");
  const url = new URL(process.env.DATABASE_MIGRATION_URL!);
  assertApprovedTarget(url);
  url.search = "";
  // Local review mode (a database on this computer) has no TLS; Neon always uses verified TLS.
  const local =
    process.env.LOCAL_REVIEW_DATABASE === "1" &&
    ["127.0.0.1", "localhost"].includes(url.hostname);
  return new Pool({
    connectionString: url.toString(),
    ssl: local ? false : { rejectUnauthorized: true },
  });
}
export async function readTestCode(pool: Pool, email: string, id: string) {
  const rows = (
    await pool.query(
      "select payload_encrypted from private.development_email where recipient=$1 order by created_at desc limit 20",
      [email],
    )
  ).rows;
  const challenge = (
    await pool.query(
      "select code_hash from private.email_challenges where id=$1",
      [id],
    )
  ).rows[0];
  for (const row of rows) {
    const payload = Buffer.from(row.payload_encrypted, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.BETTER_AUTH_SECRET!.slice(0, 64), "hex"),
      payload.subarray(0, 12),
    );
    decipher.setAuthTag(payload.subarray(12, 28));
    const data = JSON.parse(
      Buffer.concat([
        decipher.update(payload.subarray(28)),
        decipher.final(),
      ]).toString(),
    );
    const code = data.text?.match(/verification code is: (\d{6})/)?.[1];
    if (
      code &&
      createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
        .update(`${id}:${code}`)
        .digest("hex") === challenge?.code_hash
    )
      return code as string;
  }
  throw new Error("Synthetic OTP message not found");
}
async function ageFixtureRequests(pool: Pool, email: string) {
  if (
    !/^(otp-ui-|admin-ui-|invited-admin-ui-|security-ui-|changed-security-ui-)/.test(
      email,
    ) ||
    !email.endsWith("@careathome.test")
  )
    throw new Error(
      "Only isolated synthetic OTP fixtures may accelerate cooldowns",
    );
  // Keep production limits unchanged. Age only this disposable fixture's requests.
  await pool.query(
    "update private.email_challenges set created_at=now()-interval '61 minutes' where email=$1",
    [email],
  );
}
export async function fillEmailCode(form: Locator, pool: Pool, email: string) {
  await ageFixtureRequests(pool, email);
  if (!(await form.locator('[data-auto-send="true"]').count())) {
    await form
      .getByRole("button", {
        name: /^(Send verification code|Send a new code)$/,
      })
      .click();
  }
  const hidden = form.locator('input[name="otp_id"]');
  await expect(hidden).not.toHaveValue("");
  let code = "";
  await expect
    .poll(
      async () => {
        try {
          code = await readTestCode(pool, email, await hidden.inputValue());
          return true;
        } catch {
          return false;
        }
      },
      { timeout: 30000, intervals: [500, 1000] },
    )
    .toBe(true);
  await form.getByLabel("Six-digit email code", { exact: true }).fill(code);
}
export async function verifyEmailGate(
  page: Page,
  pool: Pool,
  email: string,
  remember = false,
) {
  await ensureSyntheticMobile(pool, email);
  const session = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  if (session?.session?.emailOtpVerified) {
    await page.goto("/dashboard");
    return;
  }
  // Auto-send can run before fillEmailCode; prepare the fixture before navigation.
  await ageFixtureRequests(pool, email);
  await ensureSyntheticMobile(pool, email);
  await page.goto("/auth/email-code");
  const form = page.locator("form").filter({
    has: page.getByRole("button", {
      name: "Verify and continue",
      exact: true,
    }),
  });
  await fillEmailCode(form, pool, email);
  if (remember)
    await form.getByLabel("Remember this private device for 30 days").check();
  await form
    .getByRole("button", { name: "Verify and continue", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

/**
 * Patients and professionals must have an active mobile number (migration 061), or the workspace
 * asks for one first. Older journeys aren't about that screen, so their synthetic accounts get a
 * 0399… number (not a real mobile range). tests/e2e/required-mobile.spec.ts covers the screen itself.
 */
export async function ensureSyntheticMobile(pool: Pool, email: string) {
  if (!/@(careathome|example)\.test$/.test(email)) return;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      await pool.query(
        'update public.identity_users set "phoneNumber"=$2,"phoneConsentAt"=now() where lower(email)=lower($1) and "phoneNumber" is null',
        [
          email,
          "+92399" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"),
        ],
      );
      return;
    } catch {
      /* The random number was taken: try another. */
    }
  }
}

/** Exercise real OTP on older role journeys, without modifying their cooldowns. */
export async function finishSyntheticSignIn(page: Page) {
  await expect(page).toHaveURL(/\/(dashboard|auth\/email-code)(\/|$)/, {
    timeout: 90000,
  });
  const session = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  if (session?.session?.emailOtpVerified) {
    if (typeof session?.user?.email === "string") {
      const pool = otpTestPool();
      await ensureSyntheticMobile(pool, session.user.email).finally(() =>
        pool.end(),
      );
    }
    return;
  }
  // A sign-in can briefly visit /dashboard before its server-side OTP redirect.
  await expect(page).toHaveURL(/\/auth\/email-code(?:\?|$)/);
  const email = session?.user?.email;
  if (typeof email !== "string" || !email.endsWith("@careathome.test"))
    throw new Error("This helper only reads synthetic test mail.");
  const pool = otpTestPool();
  try {
    const hidden = page.locator('input[name="otp_id"]');
    const deliveryAlert = page.locator("main").getByRole("alert");
    await expect
      .poll(
        async () =>
          (await hidden.inputValue()) ||
          (await deliveryAlert.allTextContents()).join(" "),
      )
      .not.toBe("");
    if (!(await hidden.inputValue())) {
      await expect(deliveryAlert).toContainText("Wait 60 seconds");
      // Respect the live server cooldown for shared demonstration fixtures.
      await page.waitForTimeout(61000);
      await page
        .getByRole("button", { name: "Send verification code", exact: true })
        .click();
    }
    await expect(hidden).not.toHaveValue("");
    let code = "";
    await expect
      .poll(async () => {
        try {
          code = await readTestCode(pool, email, await hidden.inputValue());
          return true;
        } catch {
          return false;
        }
      })
      .toBe(true);
    await page.getByLabel("Six-digit email code", { exact: true }).fill(code);
    await ensureSyntheticMobile(pool, email);
    await page
      .getByRole("button", { name: "Verify and continue", exact: true })
      .click();
    await expect(page).toHaveURL(/\/dashboard$/);
  } finally {
    await pool.end();
  }
}
