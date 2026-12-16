import { expect, type Page } from "@playwright/test";

/**
 * On step 2 of the booking wizard (area and address already filled), tries random visit times until the
 * named professional is free, and leaves the wizard on step 3. Earlier runs leave confirmed visits with the
 * demo nurse on the shared database, so a single random time can collide with one of them.
 */
export async function continueWhenFree(
  page: Page,
  professional: RegExp,
  visitTime: () => string,
  attempts = 6,
) {
  for (let attempt = 1; ; attempt++) {
    await page.getByLabel("Date and time").fill(visitTime());
    await page.getByRole("button", { name: "Continue", exact: true }).click();
    await expect(
      page.getByText("Finding professionals who are free at that time…"),
    ).toHaveCount(0, { timeout: 30000 });
    if (await page.getByLabel(professional).isVisible()) return;
    if (attempt >= attempts)
      throw new Error("The professional was busy at every time tried");
    await page.getByRole("button", { name: "Back", exact: true }).click();
  }
}
