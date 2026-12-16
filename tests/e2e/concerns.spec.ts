import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("a patient's safety concern reaches the top of the admin queue and gets an outcome", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  const marker = "Synthetic safety test " + Date.now();
  await signIn(page, "patient");
  await page.goto("/dashboard/bookings");
  await page.locator('a[href^="/dashboard/bookings/"]').first().click();
  // A visit with an open chat also shows "Report this chat"; use the visit's own form.
  const visitReport = page.locator("details", {
    has: page.getByText("Report a concern", { exact: true }),
  });
  await visitReport.getByText("Report a concern", { exact: true }).click();
  await visitReport
    .getByLabel("What is it about?")
    .selectOption("Safety concern");
  await visitReport.getByLabel("What happened?").fill(marker);
  await visitReport.getByRole("button", { name: "Send report" }).click();
  await expect(page.getByRole("status")).toBeVisible();

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, "admin");
  await admin.goto("/dashboard/concerns");
  // SOS alerts from other tests may sit above it; nothing less urgent may.
  const first = admin.locator('a[href^="/dashboard/concerns/"]', {
    hasText: marker,
  });
  await expect(first).toContainText("Urgent · Safety concern");
  const queue = await admin
    .locator('a[href^="/dashboard/concerns/"]')
    .allTextContents();
  const position = queue.findIndex((text) => text.includes(marker));
  expect(
    queue.slice(0, position).every((text) => /^(SOS|Urgent) · /.test(text)),
  ).toBe(true);
  await first.click();
  await admin.getByLabel("Status").selectOption("Resolved");
  await admin
    .getByLabel(/Outcome for the reporter/)
    .fill("We spoke to the professional and assigned another one.");
  await admin.getByRole("button", { name: "Save" }).click();
  await expect(
    admin.getByText("Resolved", { exact: true }).first(),
  ).toBeVisible();
  await adminContext.close();

  await page.goto("/dashboard/support");
  await expect(
    page.getByText("We spoke to the professional and assigned another one."),
  ).toBeVisible();
});
