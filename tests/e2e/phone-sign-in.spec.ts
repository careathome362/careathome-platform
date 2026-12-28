import { test, expect, type Page } from "@playwright/test";
import { createDecipheriv, createHmac } from "node:crypto";
import type { Pool } from "pg";
import {
  otpTestPool,
  readTestCode,
  finishSyntheticSignIn,
} from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
test.use({ trace: "off" });

/**
 * Phone sign-up (migration 059). Test numbers 0300 0000000–0300 0000999 never reach a phone: their SMS go
 * to the private test inbox as <digits>@sms.test, so these journeys run without a SIM.
 */
async function readSmsCode(pool: Pool, phone: string, id: string) {
  const recipient = phone.replace(/^\+/, "") + "@sms.test";
  const rows = (
    await pool.query(
      "select payload_encrypted from private.development_email where recipient=$1 order by created_at desc limit 10",
      [recipient],
    )
  ).rows;
  const hash = (
    await pool.query(
      "select code_hash from private.email_challenges where id=$1",
      [id],
    )
  ).rows[0]?.code_hash;
  for (const row of rows) {
    const payload = Buffer.from(row.payload_encrypted, "base64");
    const decipher = createDecipheriv(
      "aes-256-gcm",
      Buffer.from(process.env.BETTER_AUTH_SECRET!.slice(0, 64), "hex"),
      payload.subarray(0, 12),
    );
    decipher.setAuthTag(payload.subarray(12, 28));
    const text = JSON.parse(
      Buffer.concat([
        decipher.update(payload.subarray(28)),
        decipher.final(),
      ]).toString(),
    ).text as string;
    const code = text.match(/^CareAtHome: (\d{6}) is your code/)?.[1];
    if (
      code &&
      createHmac("sha256", process.env.BETTER_AUTH_SECRET!)
        .update(`${id}:${code}`)
        .digest("hex") === hash
    )
      return code;
  }
  throw new Error("Test SMS not found");
}

async function enterSmsCode(page: Page, pool: Pool, phone: string) {
  const hidden = page.locator('input[name="otp_id"]');
  await expect(hidden).not.toHaveValue("", { timeout: 30000 });
  let code = "";
  await expect
    .poll(async () => {
      try {
        code = await readSmsCode(pool, phone, await hidden.inputValue());
        return true;
      } catch {
        return false;
      }
    })
    .toBe(true);
  await page.getByLabel("Six-digit SMS code", { exact: true }).fill(code);
  await page
    .getByRole("button", { name: "Verify and continue", exact: true })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/);
}

const password = "SyntheticOnlyPass123!";

// Phone sign-in starts switched off (migration 060); these journeys run with it on, then switch it back.
test.beforeAll(async () => {
  const pool = otpTestPool();
  await pool.query("update private.sms_settings set phone_signin=true");
  await pool.end();
});
test.afterAll(async () => {
  const pool = otpTestPool();
  await pool.query("update private.sms_settings set phone_signin=false");
  await pool.end();
});

test("with phone sign-in off, sign-up and sign-in look as before", async ({
  page,
}) => {
  const pool = otpTestPool();
  await pool.query("update private.sms_settings set phone_signin=false");
  try {
    await page.goto("/auth?mode=register");
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Send my code by")).toHaveCount(0);
    await expect(page.getByLabel("Your active mobile number")).toBeVisible();
    await page.goto("/auth");
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeVisible();
    await page.goto("/auth/recovery");
    await expect(
      page.getByLabel("Email address", { exact: true }),
    ).toBeVisible();
  } finally {
    await pool.query("update private.sms_settings set phone_signin=true");
    await pool.end();
  }
});

test("a patient signs up with only a mobile number, gets the code by SMS, and signs in with the number", async ({
  page,
}) => {
  const pool = otpTestPool();
  const tail = String(100 + Math.floor(Math.random() * 800));
  const phone = "+923000000" + tail;
  try {
    // A previous run may have used this test number: free it.
    await pool.query("delete from private.released_phones where phone=$1", [
      phone,
    ]);
    await pool.query(
      'update public.identity_users set "phoneNumber"=null,"phoneVerified"=false where "phoneNumber"=$1',
      [phone],
    );
    await pool.query("delete from private.email_challenges where email=$1", [
      phone,
    ]);

    await page.goto("/auth?mode=register");
    await page.getByLabel("Full name").fill("Phone Patient");
    await page.getByLabel("Mobile number").fill("0300000" + "0" + tail);
    await expect(page.getByLabel("Mobile number")).toHaveValue(
      "0300 0000" + tail,
    );
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel(/privacy notice/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/auth\/email-code/);
    await expect(page.getByText("SMS verification")).toBeVisible();
    await enterSmsCode(page, pool, phone);
    const row = (
      await pool.query(
        'select email,"phoneVerified" from public.identity_users where "phoneNumber"=$1',
        [phone],
      )
    ).rows[0];
    expect(row.phoneVerified).toBe(true);
    expect(row.email).toMatch(/@phone\.careathome\.invalid$/);
    // The placeholder address is never shown.
    await page.goto("/dashboard/settings");
    await expect(page.getByText("No email yet.")).toBeVisible();
    await expect(page.getByText("phone.careathome.invalid")).toHaveCount(0);

    // Sign out, then sign in with the number.
    await page.context().clearCookies();
    await pool.query(
      "update private.email_challenges set created_at=now()-interval '61 minutes' where email=$1",
      [phone],
    );
    await page.goto("/auth");
    await page
      .getByLabel("Email address or mobile number")
      .fill("0300 0000" + tail);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(/\/auth\/email-code/);
    await expect(page.getByText("SMS verification")).toBeVisible();
    await enterSmsCode(page, pool, phone);

    // One number opens one account.
    await page.context().clearCookies();
    await page.goto("/auth?mode=register");
    await page.getByLabel("Full name").fill("Second Person");
    await page.getByLabel("Mobile number").fill("0300 0000" + tail);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel(/privacy notice/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText(/already linked to an account/)).toBeVisible();
  } finally {
    await pool.end();
  }
});

test("someone with both contacts picks SMS or email on the code screen", async ({
  page,
}) => {
  const pool = otpTestPool();
  const tail = String(100 + Math.floor(Math.random() * 800));
  const phone = "+923000000" + tail;
  const email = `both-${Date.now()}@careathome.test`;
  try {
    await pool.query(
      'update public.identity_users set "phoneNumber"=null,"phoneVerified"=false where "phoneNumber"=$1',
      [phone],
    );
    await pool.query("delete from private.released_phones where phone=$1", [
      phone,
    ]);
    await pool.query("delete from private.email_challenges where email=$1", [
      phone,
    ]);
    await page.goto("/auth?mode=register");
    await page.getByLabel("Full name").fill("Both Contacts");
    await page.getByLabel(/^Email address/).fill(email);
    await page.getByLabel("Mobile number").fill("0300 0000" + tail);
    await page.getByRole("radio", { name: "SMS" }).check();
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByLabel(/privacy notice/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page).toHaveURL(/\/auth\/email-code\?via=sms/);
    await expect(page.getByRole("radio", { name: /SMS/ })).toBeChecked();
    await expect(
      page.getByText("0300 ••••" + tail.slice(-3), { exact: true }),
    ).toBeVisible();
    await expect(page.getByRole("radio", { name: /Email/ })).toBeVisible();
    await enterSmsCode(page, pool, phone);
    expect(
      (
        await pool.query(
          'select "phoneVerified" from public.identity_users where lower(email)=$1',
          [email],
        )
      ).rows[0].phoneVerified,
    ).toBe(true);
  } finally {
    await pool.end();
  }
});

test("an administrator adds an SMS sender, makes it active in one step, and deletes it", async ({
  page,
}) => {
  test.setTimeout(240000);
  await page.goto("/dashboard/sms");
  await expect(page).toHaveURL(/\/auth/);
  await page.goto("/auth");
  await page
    .getByLabel("Email address or mobile number")
    .fill("admin@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("admin"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  const pool = otpTestPool();
  const label = "Test SIM " + Date.now();
  try {
    // Sender changes need the authenticator; stand in for a session that passed it (test only).
    await pool.query(
      `update public.identity_users set "twoFactorEnabled"=true where email='admin@careathome.test'`,
    );
    await pool.query(
      `update public.identity_sessions set "mfaVerified"=true where "userId"=(select id from public.identity_users where email='admin@careathome.test')`,
    );
    await page.goto("/dashboard/sms");
    await expect(
      page.getByRole("heading", { name: "SMS codes" }),
    ).toBeVisible();
    const add = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Add sender" }) });
    await add.getByLabel("Name").fill(label);
    await add.getByLabel("textbee device ID").fill("device123");
    await add.getByLabel("API key").fill("synthetic-key-1234567890");
    await add
      .getByLabel("Current password", { exact: true })
      .fill(demoPassword("admin"));
    // The demo admin just got a sign-in code: wait out the 60-second cooldown.
    await page.waitForTimeout(61000);
    await add
      .getByRole("button", {
        name: /^(Send verification code|Send a new code)$/,
      })
      .click();
    const hidden = add.locator('input[name="otp_id"]');
    await expect(hidden).not.toHaveValue("", { timeout: 30000 });
    let code = "";
    await expect
      .poll(async () => {
        try {
          code = await readTestCode(
            pool,
            "admin@careathome.test",
            await hidden.inputValue(),
          );
          return true;
        } catch {
          return false;
        }
      })
      .toBe(true);
    await add.getByLabel("Six-digit email code", { exact: true }).fill(code);
    await add.getByRole("button", { name: "Add sender" }).click();
    await expect(page.getByText(/Sender added/)).toBeVisible({
      timeout: 30000,
    });
    const saved = (
      await pool.query(
        "select id,role,api_key_encrypted from private.sms_senders where label=$1",
        [label],
      )
    ).rows[0];
    expect(saved.role).toBe("off");
    expect(saved.api_key_encrypted).not.toContain("synthetic");

    // Switching needs only the password.
    await page.reload();
    const item = page.locator(".security-item").filter({ hasText: label });
    await item.getByText("Switch").click();
    await item.getByLabel("Make this sender").selectOption("active");
    await item
      .getByLabel("Current password", { exact: true })
      .first()
      .fill(demoPassword("admin"));
    await item.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText("This sender now sends all SMS codes."),
    ).toBeVisible({ timeout: 30000 });
    expect(
      (
        await pool.query("select role from private.sms_senders where id=$1", [
          saved.id,
        ])
      ).rows[0].role,
    ).toBe("active");
    await page.reload();
    const again = page.locator(".security-item").filter({ hasText: label });
    await again.getByText("Switch").click();
    await again.getByLabel("Make this sender").selectOption("delete");
    await again
      .getByLabel("Current password", { exact: true })
      .first()
      .fill(demoPassword("admin"));
    await again.getByRole("button", { name: "Save", exact: true }).click();
    // The sender (and its form) leave the list.
    await expect(
      page.locator(".security-item").filter({ hasText: label }),
    ).toHaveCount(0, { timeout: 30000 });
    expect(
      (
        await pool.query(
          "select action from public.audit_log where target=$1 order by created_at",
          [saved.id],
        )
      ).rows.map((r) => r.action),
    ).toEqual(["sms_sender_saved", "sms_sender_active", "sms_sender_deleted"]);
  } finally {
    await pool.query("delete from private.sms_senders where label=$1", [label]);
    await pool.query(
      `update public.identity_users set "twoFactorEnabled"=false where email='admin@careathome.test'`,
    );
    await pool.end();
  }
});
