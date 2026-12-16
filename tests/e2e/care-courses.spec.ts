import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "provider") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

/** A Karachi (UTC+5) wall-clock time far enough ahead to avoid earlier test visits. */
function firstVisit(): string {
  const days = 40 + Math.floor(Math.random() * 30);
  const hour = 9 + Math.floor(Math.random() * 8);
  const local = new Date(Date.now() + days * 86400000 + 5 * 3600000);
  return `${local.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

test("a patient books a care course and the professional accepts it as a whole", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  await signIn(page, "patient");
  await page.goto("/dashboard/new");
  await page.getByLabel(/Care course/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Date and time").fill(firstVisit());
  await page.getByLabel("Number of visits").selectOption("2");
  await page.getByLabel("Service area", { exact: true }).fill("Peshawar");
  await page
    .getByLabel("Visit address", { exact: true })
    .fill("Synthetic course test address");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel(/Sara Ahmed/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  // The review step's summary row (the form's own "Course schedule" group is also on the page).
  await expect(
    page.getByRole("term").filter({ hasText: "Course schedule" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Send course request" }).click();
  await expect(page.getByRole("status")).toContainText("Course request sent");
  await expect(
    page.getByText("Pending", { exact: true }).first(),
  ).toBeVisible();
  const courseUrl = page.url().split("?")[0];
  const visitHref = await page
    .locator('a[href^="/dashboard/bookings/"]')
    .first()
    .getAttribute("href");

  const providerContext = await browser.newContext();
  const pro = await providerContext.newPage();
  await signIn(pro, "provider");
  await pro.goto(visitHref!);
  await expect(pro).toHaveURL(/\/dashboard\/courses\//);
  await expect(
    pro.getByRole("heading", { name: "A care course request for you" }),
  ).toBeVisible();
  await pro.getByRole("button", { name: "Accept course" }).click();
  await expect(
    pro.getByText("Not Started", { exact: true }).first(),
  ).toBeVisible();
  await providerContext.close();

  await page.goto(courseUrl);
  await expect(
    page.getByText("Not Started", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("0 of 2 done")).toBeVisible();
  await page.goto("/dashboard/notifications");
  await expect(
    page.getByText("Your care course is confirmed").first(),
  ).toBeVisible();
});
