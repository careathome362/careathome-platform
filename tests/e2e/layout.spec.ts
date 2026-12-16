import { mkdirSync } from "node:fs";
import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

const widths = [375, 768, 1280];
const pages: Record<string, string[]> = {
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
    "/dashboard",
    "/dashboard/bookings",
    "/dashboard/new",
    "/dashboard/courses",
    "/dashboard/messages",
    "/dashboard/records",
    "/dashboard/reports",
    "/dashboard/payments",
    "/dashboard/reviews",
    "/dashboard/support",
    "/dashboard/notifications",
    "/dashboard/profile",
    "/dashboard/settings",
  ],
  provider: [
    "/dashboard",
    "/dashboard/bookings",
    "/dashboard/schedule",
    "/dashboard/earnings",
    "/dashboard/courses",
    "/dashboard/messages",
    "/dashboard/records",
    "/dashboard/profile",
    "/dashboard/settings",
  ],
  admin: [
    "/dashboard",
    "/dashboard/bookings",
    "/dashboard/providers",
    "/dashboard/users",
    "/dashboard/services",
    "/dashboard/payments",
    "/dashboard/payouts",
    "/dashboard/concerns",
    "/dashboard/audit",
    "/dashboard/requests",
    "/dashboard/settings",
  ],
};

/** Elements that run past the right or left edge of the screen (fixed layers and hidden content excluded). */
async function overflow(page: Page) {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const out: string[] = [];
    for (const el of Array.from(document.querySelectorAll("body *"))) {
      const style = getComputedStyle(el);
      if (
        style.position === "fixed" ||
        style.visibility === "hidden" ||
        style.display === "none"
      )
        continue;
      // Containers that scroll sideways on purpose (tables, filter chips) and the off-screen menu are excluded.
      if (
        el.closest(
          "dialog:not([open]), [hidden], .table-scroll, .filter-row, .sidebar",
        )
      )
        continue;
      const box = el.getBoundingClientRect();
      if (box.width === 0 || box.height === 0) continue;
      if (box.right > width + 1 || box.left < -1)
        out.push(
          `${el.tagName.toLowerCase()}.${String((el as HTMLElement).className).split(" ")[0]} (${Math.round(box.left)}–${Math.round(box.right)})`,
        );
      if (out.length >= 5) break;
    }
    return {
      scroll: document.documentElement.scrollWidth > window.innerWidth + 1,
      out,
    };
  });
}

async function check(
  page: Page,
  role: string,
  lang: string,
  extra: string[] = [],
) {
  const dir = process.env.LAYOUT_SCREENSHOTS ?? "test-results/layout";
  mkdirSync(dir, { recursive: true });
  for (const width of widths) {
    await page.setViewportSize({ width, height: width === 375 ? 812 : 900 });
    for (const path of [...pages[role], ...extra]) {
      await page.goto(path);
      // Phones show the sign-in card (an h2) without the large intro title, so any visible heading will do.
      await expect(page.locator("h1:visible, h2:visible").first()).toBeVisible({
        timeout: 60000,
      });
      const result = await overflow(page);
      const name = `${role}-${lang}-${width}-${path.replace(/[/?=]+/g, "_") || "home"}`;
      if (width !== 768)
        await page.screenshot({ path: `${dir}/${name}.png`, fullPage: true });
      expect
        .soft(result, `${name}: sideways scrolling or content off the screen`)
        .toEqual({ scroll: false, out: [] });
    }
  }
}

async function signIn(page: Page, role: "patient" | "provider" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

async function language(page: Page, to: "ur" | "en") {
  await page.goto("/dashboard/settings");
  const now = await page.locator("html").getAttribute("lang");
  if (now === to) return;
  await page
    .getByRole("button", { name: /^Account menu for |اکاؤنٹ مینو/ })
    .click();
  await page.locator(".account-panel .language-switch").click();
  await expect(page.locator("html")).toHaveAttribute("lang", to);
}

test("public pages fit every screen in English and Urdu", async ({ page }) => {
  test.setTimeout(600000);
  await check(page, "public", "en");
  await page.goto("/");
  await page.getByRole("button", { name: "اردو" }).first().click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await check(page, "public", "ur");
});

for (const role of ["patient", "provider", "admin"] as const)
  test(`${role} screens fit every screen`, async ({ page }) => {
    test.setTimeout(900000);
    await signIn(page, role);
    await page.goto("/dashboard/bookings");
    const visit = await page
      .locator('a[href^="/dashboard/bookings/"]')
      .first()
      .getAttribute("href");
    const extra = visit ? [visit] : [];
    await check(page, role, "en", extra);
    if (role !== "admin") {
      await language(page, "ur");
      try {
        await check(page, role, "ur", extra);
      } finally {
        await language(page, "en");
      }
    }
  });
