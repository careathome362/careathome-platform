import { test, expect } from "@playwright/test";
test.use({ trace: "off" });

test("search can ask for a female professional", async ({ page }) => {
  await page.goto("/providers?gender=Female");
  await expect(page.getByLabel("Professional’s gender")).toHaveValue("Female");
  const cards = page.locator(".provider-card");
  await expect(cards.first()).toContainText("Female nurse");
  for (const text of await cards.allInnerTexts())
    expect(text).toMatch(/Female (nurse|physiotherapist)/);
});
