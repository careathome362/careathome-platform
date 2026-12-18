import {
  finishSyntheticSignIn,
  otpTestPool,
  readTestCode,
} from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "provider" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

// Needs a confirmed, unpaid seeded visit (`npm.cmd run local:seed-care`).
test("a patient pays the professional directly for the visit and the supplies used, both confirm, and the commission is recorded", async ({
  browser,
}) => {
  test.setTimeout(300000);
  // A finished, unpaid visit between the demo patient and the demo nurse.
  const pool = otpTestPool();
  let visit = "";
  try {
    const r = await pool.query(
      `with t as (select now()-interval '40 days'-make_interval(mins=>(random()*50000)::int) as at)
       update public.bookings b set status='Completed',starts_at=t.at,ends_at=t.at+interval '1 hour',
        busy_until=t.at+interval '90 minutes'
       from t
       where b.id=(select b2.id from public.bookings b2
         join public.identity_users p on p.id=b2.patient_id and p.email='patient@careathome.test'
         join public.identity_users n on n.id=b2.provider_id and n.email='provider@careathome.test'
         where b2.status='Confirmed' and b2.accepted_at is not null and b2.starts_at>now()+interval '2 days'
          and not exists(select 1 from public.payments x where x.booking_id=b2.id)
         order by b2.starts_at desc limit 1)
       returning b.id`,
    );
    visit = r.rows[0]?.id;
  } finally {
    await pool.end();
  }
  expect(visit, "a confirmed unpaid visit to finish").toBeTruthy();
  // The professional lists a supply they used; the patient sees it on one bill.
  const pro = await browser.newPage();
  await signIn(pro, "provider");
  await pro.goto("/dashboard/bookings/" + visit);
  const supplies = pro.locator("section#supplies");
  await expect(supplies).toContainText("Items used");
  const pick = supplies.locator("select[name=p_guide]");
  const kit = await pick
    .locator("option", { hasText: "Dressing kit" })
    .getAttribute("value");
  await pick.selectOption(kit!);
  await supplies.getByLabel("Price each").fill("300");
  await supplies.getByRole("button", { name: "Add item" }).click();
  await expect(pro.locator("section#supplies")).toContainText(
    "Waiting for approval",
  );
  await expect(pro.locator("section#pay")).toContainText(
    "Waiting for the patient to approve",
  );

  const patient = await browser.newPage();
  await signIn(patient, "patient");
  await patient.goto("/dashboard/bookings/" + visit);
  await expect(patient.locator("section#supplies")).toContainText(
    "Dressing kit",
  );
  const card = patient.locator("section").filter({ hasText: /^Pay \S+ Rs/ });
  await expect(card.locator(".pay-breakdown")).toContainText("Items used");
  await expect(card.locator(".pay-breakdown")).toContainText("300");
  await expect(
    card.getByRole("button", { name: /I’ve paid Rs/ }),
  ).toBeVisible();
  await card.getByRole("radio", { name: "JazzCash" }).check({ force: true });
  await card.getByLabel("Transaction ID (optional)").fill("JC-" + Date.now());
  await card.getByRole("button", { name: /I’ve paid Rs/ }).click();
  await expect(
    patient.getByText(/You marked Rs.+as paid by JazzCash/),
  ).toBeVisible();

  await pro.reload();
  const check = pro.locator("section#pay");
  await expect(check).toContainText("The patient says they paid");
  await check.getByRole("button", { name: /^Received Rs/ }).click();
  await expect(
    pro.getByRole("link", { name: /Download receipt CAH-\d{4}-\d{6}/ }),
  ).toBeVisible();
  await expect(pro.locator("section#supplies")).toContainText("Approved");
  await patient.reload();
  await expect(
    patient.getByRole("link", { name: /Download receipt CAH-\d{4}-\d{6}/ }),
  ).toBeVisible();
  await expect(patient.getByText(/\+ items Rs/)).toBeVisible();
  await pro.goto("/dashboard/commission");
  await expect(
    pro.getByRole("heading", { level: 1, name: "Commission" }),
  ).toBeVisible();
});

test("a professional sees earnings and saves a payout account", async ({
  page,
}) => {
  test.setTimeout(180000);
  await signIn(page, "provider");
  await page.goto("/dashboard/earnings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Earnings" }),
  ).toBeVisible();
  await expect(
    page.getByText("No commission during the launch period", { exact: false }),
  ).toBeVisible();
  await page.getByLabel("Receive by").selectOption("JazzCash");
  await page.getByLabel("Account title").fill("Sara Ahmed");
  await page.getByLabel("IBAN or mobile account number").fill("03001234567");
  await page
    .getByRole("button", { name: /^(Save account|Update your account)$/ })
    .click();
  await expect(page.getByText("Changes saved successfully.")).toBeVisible();
  await expect(page.getByText("•••••••4567", { exact: false })).toBeVisible();
});

test("administrators see the payouts screen and the commission setting", async ({
  page,
}) => {
  test.setTimeout(180000);
  await signIn(page, "admin");
  await page.goto("/dashboard/payouts");
  await expect(
    page.getByRole("heading", { level: 1, name: "Payouts" }),
  ).toBeVisible();
  const commission = page.locator("#commission");
  await expect(commission.getByText("In force now")).toBeVisible();
  await expect(commission.getByRole("table")).toContainText("Launch rate");
  // Clear a change left waiting by an earlier run, then schedule one for real: password and email code.
  const cancel = commission.getByRole("button", { name: "Cancel change" });
  if (await cancel.isVisible()) {
    await cancel.click();
    await expect(cancel).toHaveCount(0);
  }
  await commission.getByText("Change the commission").click();
  const form = commission.locator("form").filter({
    has: page.getByRole("button", { name: "Schedule change" }),
  });
  await form.getByLabel("New rate, %").fill("5");
  const start = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
  await form.getByLabel("Starts on").fill(start);
  await form
    .getByLabel("Reason (shown to professionals)")
    .fill("Covers payment and support costs");
  await form
    .getByLabel("Current password", { exact: true })
    .fill(demoPassword("admin"));
  const pool = otpTestPool();
  try {
    // Admin money changes also need the authenticator. The demo admin has none, so stand in for a session
    // that passed it, for this test only (changing the session retires email codes, so do it first).
    await pool.query(
      `update public.identity_users set "twoFactorEnabled"=true where email='admin@careathome.test'`,
    );
    await pool.query(
      `update public.identity_sessions set "mfaVerified"=true where "userId"=(select id from public.identity_users where email='admin@careathome.test')`,
    );
    // The demo admin just received a sign-in code, so respect the 60-second cooldown before asking again.
    await page.waitForTimeout(61000);
    await form
      .getByRole("button", {
        name: /^(Send verification code|Send a new code)$/,
      })
      .click();
    const hidden = form.locator('input[name="otp_id"]');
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
    await form.getByLabel("Six-digit email code", { exact: true }).fill(code);
    await form.getByRole("button", { name: "Schedule change" }).click();
    await expect(commission.getByText(/^Changes to 5%/)).toBeVisible({
      timeout: 30000,
    });
  } finally {
    await pool.query(
      `update public.identity_users set "twoFactorEnabled"=false where email='admin@careathome.test'`,
    );
    await pool.end();
  }
  // Withdraw it again so other tests see the launch rate.
  await commission.getByRole("button", { name: "Cancel change" }).click();
  await expect(
    commission.getByRole("button", { name: "Cancel change" }),
  ).toHaveCount(0);
});
