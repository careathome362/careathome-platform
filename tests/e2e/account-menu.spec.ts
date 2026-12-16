import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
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

test("the account photo opens a Google-style menu that leads to account settings", async ({
  page,
}) => {
  test.setTimeout(180000);
  await signIn(page);
  const button = page.getByRole("button", { name: /^Account menu for / });
  await button.focus();
  await page.keyboard.press("Enter");
  const menu = page.getByRole("region", { name: /^Account menu for / });
  await expect(menu).toContainText("patient@careathome.test");
  await expect(
    page.getByRole("link", { name: "Manage your account" }),
  ).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(button).toBeFocused();
  await button.click();
  await page.getByRole("link", { name: "Manage your account" }).click();
  await expect(page).toHaveURL(/\/dashboard\/settings$/);
});

test("the account menu fits a phone in Urdu", async ({ page }) => {
  test.setTimeout(180000);
  await signIn(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByRole("button", { name: /^Account menu for / }).click();
  await page
    .getByRole("region", { name: /^Account menu for / })
    .getByRole("button", { name: /Urdu|اردو/ })
    .click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: /اکاؤنٹ مینو/ })).toHaveCount(
    0,
  );
  await page.getByRole("button", { name: /اکاؤنٹ مینو/ }).click();
  const menu = page.getByRole("region", { name: /اکاؤنٹ مینو/ });
  await expect(menu).toBeVisible();
  const box = (await menu.boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(375);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  // Leave the demo patient in English for the other suites.
  await menu.getByRole("button", { name: /English|انگریزی/ }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});
