import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { saveTheme } from "./theme-helpers";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.use({ trace: "off" });

/** NFR-010: automated WCAG 2 A/AA checks on every main screen, per role, in light and dark appearance. */
const screens: Record<string, string[]> = {
  public: [
    "/",
    "/services",
    "/providers",
    "/help",
    "/privacy",
    "/auth",
    "/auth?mode=register",
  ],
  patient: [
    "",
    "bookings",
    "new",
    "courses",
    "messages",
    "records",
    "reports",
    "payments",
    "reviews",
    "support",
    "notifications",
    "profile",
    "settings",
  ],
  provider: [
    "",
    "bookings",
    "schedule",
    "earnings",
    "records",
    "reports",
    "reviews",
    "support",
    "notifications",
    "profile",
    "settings",
  ],
  admin: [
    "",
    "bookings",
    "requests",
    "concerns",
    "providers",
    "users",
    "services",
    "payments",
    "payouts",
    "business",
    "reviews",
    "support",
    "notifications",
    "settings",
    "audit",
  ],
};

type Finding = { page: string; id: string; targets: unknown[] };
async function audit(page: Page, label: string, findings: Finding[]) {
  await expect(page.locator("body")).toBeVisible();
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa"])
    .analyze();
  for (const v of result.violations)
    findings.push({
      page: label,
      id: v.id,
      targets: v.nodes.slice(0, 3).map((n) => n.target),
    });
}

async function login(page: Page, role: string) {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

for (const scheme of ["light", "dark"] as const) {
  test(`public pages meet WCAG 2 AA (${scheme})`, async ({ page }) => {
    test.setTimeout(300000);
    await saveTheme(page, scheme);
    const findings: Finding[] = [];
    for (const path of screens.public) {
      await page.goto(path);
      await audit(page, scheme + " " + path, findings);
    }
    expect(findings).toEqual([]);
  });
  for (const role of ["patient", "provider", "admin"])
    test(`${role} workspace meets WCAG 2 AA (${scheme})`, async ({ page }) => {
      test.setTimeout(600000);
      await saveTheme(page, scheme);
      await login(page, role);
      const findings: Finding[] = [];
      for (const section of screens[role]) {
        await page.goto("/dashboard" + (section ? "/" + section : ""));
        await audit(page, scheme + " " + role + " /" + section, findings);
      }
      expect(findings).toEqual([]);
    });
}
