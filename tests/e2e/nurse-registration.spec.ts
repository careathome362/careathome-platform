import { finishSyntheticSignIn } from "./otp-helpers";
import { test, expect } from "@playwright/test";
test.use({ trace: "off" });

/** Supervisor review, December 9: nurses must be able to find registration without guessing (FR-002). */
test("a nurse finds registration from the home page and registers as Pending", async ({
  page,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: /Register with CareAtHome/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Join as a nurse" }).first(),
  ).toBeVisible();
  await page
    .locator("#join")
    .getByRole("link", { name: "Register as a nurse" })
    .click();
  await expect(page).toHaveURL(/mode=register&as=nurse/);
  await expect(
    page.getByRole("heading", { name: "Register as a nurse" }),
  ).toBeVisible();
  // The professional choice and profession are already made.
  await expect(
    page.getByRole("radio", { name: /Care professional/ }),
  ).toBeChecked();
  await expect(
    page.getByRole("combobox", { name: /care professional/ }),
  ).toHaveValue("nurse");

  const email = "nurse-join-" + Date.now() + "@careathome.test";
  await page.getByLabel("Full name").fill("Joining Nurse");
  await page.getByLabel("Email address").fill(email);
  // Everyone gives an active mobile number (migration 061); 0399… is not a real mobile range.
  await page
    .getByLabel("Your active mobile number")
    .fill("0399" + String(Math.floor(Math.random() * 1e7)).padStart(7, "0"));
  await page.getByLabel(/call me on this number/).check();
  await page
    .getByLabel("Password", { exact: true })
    .fill("SyntheticOnlyPass123!");
  await page.getByLabel(/privacy notice/).check();
  await page.getByRole("button", { name: "Create account" }).click();
  await finishSyntheticSignIn(page);
  await page.goto("/dashboard/profile");
  await expect(
    page.getByText("Pending", { exact: true }).first(),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Professional profile", exact: true }),
  ).toBeVisible();
});

test("the physiotherapist link and the sign-in page link preselect the profession", async ({
  page,
}) => {
  await page.goto("/");
  await page
    .locator("#join")
    .getByRole("link", { name: "Register as a physiotherapist" })
    .click();
  await expect(
    page.getByRole("combobox", { name: /care professional/ }),
  ).toHaveValue("physiotherapist");
  await page.goto("/auth");
  await page
    .getByRole("link", { name: "Nurse or physiotherapist? Register here" })
    .click();
  await expect(
    page.getByRole("heading", { name: "Register as a nurse" }),
  ).toBeVisible();
});
