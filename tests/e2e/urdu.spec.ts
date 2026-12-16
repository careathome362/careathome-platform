import { test, expect } from "@playwright/test";
test.use({ trace: "off" });

test("the language switch shows the site in Urdu, right to left, and remembers it", async ({
  page,
}) => {
  await page.goto("/help");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await page.locator(".language-switch").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "سادہ الفاظ میں جوابات۔",
  );
  await expect(page).toHaveTitle(/مدد اور سوالات/);
  await page.goto("/privacy");
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await expect(page.locator(".language-switch")).toHaveText(/English/);
  await page.locator(".language-switch").click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("a browser that prefers Urdu starts in Urdu", async ({ browser }) => {
  const context = await browser.newContext({
    locale: "ur-PK",
    extraHTTPHeaders: { "Accept-Language": "ur-PK,ur;q=0.9" },
  });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "ur");
  await context.close();
});
