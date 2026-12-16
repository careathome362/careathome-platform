import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { continueWhenFree } from "./wizard-helpers";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

const professional = /Sara Ahmed/;

async function signIn(page: Page, role: "patient" | "provider") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

/** A wall-clock time in Asia/Karachi (UTC+5), far enough ahead to avoid earlier test visits. */
function visitTime(): string {
  const days = 40 + Math.floor(Math.random() * 35);
  const hour = 9 + Math.floor(Math.random() * 8);
  const local = new Date(Date.now() + days * 86400000 + 5 * 3600000);
  return `${local.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

async function requestWithProfessional(page: Page): Promise<string> {
  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Service area", { exact: true }).fill("Peshawar");
  await page
    .getByLabel("Visit address", { exact: true })
    .fill("Synthetic decision test address");
  await continueWhenFree(page, professional, visitTime);
  await page.getByLabel(professional).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Send visit request" }).click();
  await expect(page.getByRole("status")).toContainText("Request sent");
  await expect(
    page.getByText("Pending", { exact: true }).first(),
  ).toBeVisible();
  return page.url().split("/dashboard/bookings/")[1].split("?")[0];
}

test("a chosen professional accepts, declines, and cannot act on a cancelled request", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  await signIn(page, "patient");
  const accepted = await requestWithProfessional(page);
  const declined = await requestWithProfessional(page);
  const cancelled = await requestWithProfessional(page);
  await page.getByText("Cancel this visit", { exact: true }).click();
  // Single visits use the cancellation policy: a reason from the list (migration 033).
  await page
    .locator(".cancel-sheet")
    .getByLabel("Reason")
    .selectOption("plans_changed");
  await page
    .getByRole("button", { name: "Cancel request", exact: true })
    .click();
  await expect(
    page.getByText("Cancelled", { exact: true }).first(),
  ).toBeVisible();

  const providerContext = await browser.newContext();
  const pro = await providerContext.newPage();
  await signIn(pro, "provider");
  await pro.goto("/dashboard/bookings");
  await expect(
    pro.getByRole("heading", { name: "Requests for you" }),
  ).toBeVisible();

  await pro.goto("/dashboard/bookings/" + accepted);
  await expect(
    pro.getByRole("heading", { name: "A visit request for you" }),
  ).toBeVisible();
  await expect(pro.getByText("Synthetic decision test address")).toHaveCount(0);
  await pro.getByRole("button", { name: "Accept visit" }).click();
  await expect(
    pro.getByText("Confirmed", { exact: true }).first(),
  ).toBeVisible();
  // After acceptance the address shows in the visit details and on the patient card.
  await expect(
    pro.getByText("Synthetic decision test address").first(),
  ).toBeVisible();

  await pro.goto("/dashboard/bookings/" + declined);
  await pro.getByText("Decline…", { exact: true }).click();
  await pro.getByLabel("Reason").selectOption("Outside my area");
  await pro.getByRole("button", { name: "Decline request" }).click();

  await pro.goto("/dashboard/bookings/" + cancelled);
  await expect(
    pro.getByRole("heading", { name: "This request is no longer open." }),
  ).toBeVisible();
  await providerContext.close();

  await page.goto("/dashboard/bookings/" + accepted);
  await expect(
    page.getByText("Confirmed", { exact: true }).first(),
  ).toBeVisible();
  await page.goto("/dashboard/bookings/" + declined);
  await expect(
    page.getByText("Finding a professional", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Choose another professional" }),
  ).toBeVisible();
  await page.goto("/dashboard/notifications");
  await expect(page.getByText("Your visit is confirmed").first()).toBeVisible();
  await expect(
    page.getByText(/couldn't take this visit/).first(),
  ).toBeVisible();
});
