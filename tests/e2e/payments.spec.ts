import { finishSyntheticSignIn } from "./otp-helpers";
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
test("a patient pays a visit through the demo checkout and gets a numbered receipt", async ({
  page,
}) => {
  test.setTimeout(300000);
  await signIn(page, "patient");
  await page.goto("/dashboard/bookings");
  const links = await page
    .locator('a[href^="/dashboard/bookings/"]')
    .evaluateAll((as) => [
      ...new Set(as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!)),
    ]);
  let found = false;
  for (const href of links) {
    await page.goto(href);
    if (
      await page.getByRole("heading", { name: "Pay for this visit" }).count()
    ) {
      found = true;
      break;
    }
  }
  expect(found, "a confirmed unpaid visit").toBe(true);
  await page.getByLabel("JazzCash").check();
  await page.getByRole("button", { name: /^Pay Rs/ }).click();
  await expect(page).toHaveURL(/\/dashboard\/payments\/demo\//);
  await expect(
    page.getByText("Demonstration — no money moves", { exact: false }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Approve payment" }).click();
  await expect(
    page.getByText("Payment received. Your receipt is ready."),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Download receipt CAH-\d{4}-\d{6}/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Pay for this visit" }),
  ).toHaveCount(0);
  await page.goto("/dashboard/payments");
  await expect(page.getByText(/CAH-\d{4}-\d{6}/).first()).toBeVisible();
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
  await page.getByRole("button", { name: /payout account/ }).click();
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
  // Either a change can be scheduled, or one is waiting and can be cancelled.
  if (await commission.getByText("Change the commission").isVisible()) {
    await commission.getByText("Change the commission").click();
    await expect(commission.getByLabel("New rate, %")).toBeVisible();
    await expect(commission.getByLabel("Starts on")).toBeVisible();
  } else {
    await expect(
      commission.getByRole("button", { name: "Cancel change" }),
    ).toBeVisible();
  }
});
