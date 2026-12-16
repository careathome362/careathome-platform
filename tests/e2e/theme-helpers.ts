import type { Page } from "@playwright/test";

/** Light is the first-visit default; save a theme first, as a user would, to test others. */
export async function saveTheme(
  page: Page,
  theme: "light" | "dark" | "system",
) {
  await page.addInitScript((value) => {
    try {
      if (!localStorage.getItem("careathome-appearance"))
        localStorage.setItem("careathome-appearance", value);
    } catch {
      /* Tests that block storage keep the default. */
    }
  }, theme);
}
