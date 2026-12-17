import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ trace: "off" });

async function signIn(page: Page) {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("admin@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("admin"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("an administrator searches everything and updates support in bulk", async ({
  page,
}) => {
  test.setTimeout(120000);
  await signIn(page);
  await expect(
    page.getByRole("heading", { name: "Last 8 weeks" }),
  ).toBeVisible();

  // "/" jumps to search from anywhere in the workspace.
  // (retried, because the shortcut is ready only once the page has hydrated)
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(page.locator("#admin-search")).toBeFocused({ timeout: 1000 });
  }).toPass({ timeout: 20000 });
  await page.locator("#admin-search").fill("demo");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/dashboard\/search\?q=demo/);
  await expect(page.getByRole("status")).toContainText(/results? for/);
  await expect(
    page.getByRole("heading", { name: /^Professionals \(\d+\)$/ }),
  ).toBeVisible();
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);

  // Too-short searches are refused politely.
  await page.goto("/dashboard/search?q=a");
  await expect(page.getByText("Type at least two letters.")).toBeVisible();

  // Bulk status: select every shown conversation, mark In review, then restore.
  await page.goto("/dashboard/support");
  await page.locator("#bulk-support").waitFor();
  const boxes = page.locator('input[name="ids"]');
  const n = await boxes.count();
  expect(n).toBeGreaterThan(0);
  await page.getByLabel("Select all shown").check();
  for (let i = 0; i < n; i++) await expect(boxes.nth(i)).toBeChecked();
  await page.getByLabel("Set status").selectOption("In review");
  await page.getByRole("button", { name: "Apply to selected" }).click();
  await expect(page.getByText(/marked In review\./)).toBeVisible();

  await page.goto("/dashboard/support?status=In%20review");
  await page.getByLabel("Select all shown").check();
  await page.getByLabel("Set status").selectOption("Open");
  await page.getByRole("button", { name: "Apply to selected" }).click();
  await expect(page.getByText(/marked Open\./)).toBeVisible();
});
