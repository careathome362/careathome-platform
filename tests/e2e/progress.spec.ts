import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ trace: "off" });

async function signIn(page: Page) {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("patient@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("patient"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("a patient checks in, shares by choice, and can delete their check-ins", async ({
  page,
}) => {
  test.setTimeout(120000);
  await signIn(page);
  await page.goto("/dashboard/progress");
  await expect(
    page.getByRole("heading", { name: "How are you feeling today?" }),
  ).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  await page.getByText("Good", { exact: true }).click();
  await page.getByLabel("Anything to add? (optional)").fill("Synthetic note");
  await page.getByRole("button", { name: /Save today|Update today/ }).click();
  await expect(page.getByRole("status")).toContainText("Saved");
  await expect(page.getByText("Today you said: Good.")).toBeVisible();

  // Sharing is a deliberate choice that can be undone.
  const share = page.getByRole("button", {
    name: "Share with my professionals",
  });
  if (await share.isVisible()) {
    await share.click();
    await expect(page.getByText("Sharing is on.")).toBeVisible();
  }
  await page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(page.getByText("Sharing is off.")).toBeVisible();

  // Deleting asks first in a sheet, then removes everything.
  await page.getByRole("button", { name: "Delete all my check-ins" }).click();
  const sheet = page.getByRole("dialog", { name: "Delete all my check-ins" });
  await expect(sheet).toBeVisible();
  await sheet.getByRole("button", { name: "Yes, delete them" }).click();
  await expect(page.getByRole("status")).toContainText("deleted");
  await expect(
    page.getByRole("button", { name: "Delete all my check-ins" }),
  ).toHaveCount(0);
});
