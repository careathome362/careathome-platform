import { test, expect, type Page } from "@playwright/test";
import { createDecipheriv, randomBytes } from "node:crypto";
import type { Pool } from "pg";
import { finishSyntheticSignIn, otpTestPool } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";

// Synthetic credentials and links must not be retained in traces.
test.use({ trace: "off", actionTimeout: 20000 });

async function signInDemo(page: Page, role: "patient" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

/** The newest synthetic email to an address, decrypted from the local test inbox. */
async function latestMail(pool: Pool, email: string) {
  const { rows } = await pool.query(
    "select payload_encrypted from private.development_email where recipient=$1 order by created_at desc limit 1",
    [email],
  );
  if (!rows.length) return null;
  const payload = Buffer.from(rows[0].payload_encrypted, "base64");
  const decipher = createDecipheriv(
    "aes-256-gcm",
    Buffer.from(process.env.BETTER_AUTH_SECRET!.slice(0, 64), "hex"),
    payload.subarray(0, 12),
  );
  decipher.setAuthTag(payload.subarray(12, 28));
  return JSON.parse(
    Buffer.concat([
      decipher.update(payload.subarray(28)),
      decipher.final(),
    ]).toString(),
  ) as { subject: string; text: string; url?: string };
}

test("an idle administrator is warned, can stay, and is then signed out", async ({
  page,
}) => {
  test.setTimeout(150000);
  await page.clock.install();
  await signInDemo(page, "admin");
  await page.goto("/dashboard");
  await page.getByRole("heading", { name: "Last 8 weeks" }).waitFor();
  // Wait until the inactivity timer is running in the page.
  await expect
    .poll(() => page.evaluate(() => localStorage.getItem("cah-last-active")))
    .not.toBeNull();

  await page.clock.fastForward("13:30");
  const warning = page.getByRole("alertdialog", {
    name: "Are you still there?",
  });
  await expect(warning).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Stay signed in" }),
  ).toBeFocused();
  await page.getByRole("button", { name: "Stay signed in" }).click();
  await expect(warning).toBeHidden();

  await page.clock.fastForward("15:30");
  await expect(page).toHaveURL(/\/auth\?message=You%20were%20signed%20out/, {
    timeout: 30000,
  });
  await expect(page.getByRole("status")).toContainText("period of inactivity");
  // The session is really gone, not just hidden.
  const session = await (
    await page.request.get("/api/auth/get-session")
  ).json();
  expect(session).toBeNull();
});

test("someone without the app deletes their account from the web page", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150000);
  const pool = otpTestPool();
  const email = `security-ui-web-delete-${randomBytes(6).toString("hex")}@careathome.test`;
  try {
    const signup = await page.request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: {
        email,
        password: randomBytes(24).toString("hex"),
        name: "Synthetic web deletion",
        accountType: "patient",
      },
    });
    expect(signup.status()).toBe(200);
    const userId = (await signup.json()).user.id as string;

    // The footer link is on every public page.
    await page.goto("/");
    await page.getByRole("link", { name: "Delete your account" }).click();
    await expect(page).toHaveURL(/\/delete-account$/);

    // An unknown address gets exactly the same answer.
    await page
      .getByLabel("Email address of the account")
      .fill("nobody-here@careathome.test");
    await page
      .getByRole("button", { name: "Email me a deletion link" })
      .click();
    const answer = await page.getByRole("status").textContent();
    expect(answer).toContain("If an account uses that address");

    await page.getByLabel("Email address of the account").fill(email);
    await page
      .getByRole("button", { name: "Email me a deletion link" })
      .click();
    await expect(page.getByRole("status")).toHaveText(answer!);

    let mail: Awaited<ReturnType<typeof latestMail>> = null;
    await expect
      .poll(async () => (mail = await latestMail(pool, email))?.url ?? "", {
        timeout: 30000,
      })
      .toMatch(/\/delete-account\/confirm#[A-Za-z0-9_-]{43}$/);
    await page.goto(mail!.url!.replace(/^https?:\/\/[^/]+/, ""));
    // The token leaves the address bar once read.
    await expect(page).toHaveURL(/\/delete-account\/confirm$/);
    await page.getByLabel("I understand that this cannot be undone.").check();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page).toHaveURL(/\/delete-account\/done$/);

    const after = await pool.query(
      "select p.active,(select status from private.erasure_requests r where r.user_id=p.id) as status from public.profiles p where p.id=$1",
      [userId],
    );
    expect(after.rows[0]).toEqual({ active: false, status: "Pending" });

    // The same link cannot be used twice.
    await page.goto(mail!.url!.replace(/^https?:\/\/[^/]+/, ""));
    await page.getByLabel("I understand that this cannot be undone.").check();
    await page.getByRole("button", { name: "Delete my account" }).click();
    await expect(page.getByText(/expired or was already used/)).toBeVisible();
  } finally {
    await pool.end();
  }
});
