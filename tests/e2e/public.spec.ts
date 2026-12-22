import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const viewport of [
  { width: 390, height: 844 },
  { width: 768, height: 1024 },
  { width: 1440, height: 1000 },
]) {
  test("public pages fit " + viewport.width, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Expert care",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page
      .getByRole("link", { name: "Book a home visit", exact: true })
      .first()
      .click();
    await expect(page).toHaveURL(/services/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "A little support",
    );
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    // Phones keep the links in a menu sheet instead of wrapping rows.
    const menu = page.getByRole("button", { name: "Menu", exact: true });
    if (viewport.width < 761) {
      // "My care space" stays one tap away on phones, outside the menu.
      await expect(
        page.getByRole("link", { name: "My care space", exact: false }),
      ).toBeVisible();
      await menu.click();
      await expect(
        page
          .locator("#site-nav")
          .getByRole("button", { name: "Appearance settings", exact: true }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Close menu", exact: true }),
      ).toHaveAttribute("aria-expanded", "true");
    } else await expect(menu).toBeHidden();
    await page
      .getByRole("link", { name: "My care space", exact: false })
      .first()
      .click();
    await expect(
      page.getByRole("heading", { name: "Good to see you again" }),
    ).toBeVisible();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
}
test("unauthenticated workspace redirects to sign in", async ({ page }) => {
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/auth/);
});

test("provider search explains invalid filters and offers a reset", async ({
  page,
}) => {
  await page.goto("/providers?price=-1&start=2027-02-30T12%3A00");
  await expect(
    page.getByRole("alert").filter({ hasText: "Check your filters" }),
  ).toContainText("Check your filters");
  await expect(
    page.getByText("0 verified professionals match your search."),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "Clear filters" }).click();
  await expect(page.getByRole("status")).toHaveText(
    /\d+ verified professionals? match(?:es)? your search\./,
  );
});

test("a professional's public profile shows trust details, free times and reviews", async ({
  page,
}) => {
  await page.goto("/providers");
  await page.getByRole("link", { name: "View profile" }).first().click();
  await expect(page).toHaveURL(/\/providers\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByText("Verified profile")).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Services and prices" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "What patients say" }),
  ).toBeVisible();
  // Reviewers stay anonymous.
  await expect(page.locator(".review-card small").first()).toContainText(
    /Verified patient|^$/,
  );
  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations.map((v) => v.id)).toEqual([]);
  const request = page.getByRole("link", { name: /Request this professional/ });
  await expect(request.first()).toHaveAttribute(
    "href",
    /\/dashboard\/new\?provider=/,
  );
});

test("an unknown or malformed professional id shows not found", async ({
  page,
}) => {
  await page.goto("/providers/not-a-uuid");
  await expect(page.getByText("This page isn’t available.")).toBeVisible();
  await page.goto("/providers/00000000-0000-4000-8000-000000000000");
  await expect(page.getByText("This page isn’t available.")).toBeVisible();
});
