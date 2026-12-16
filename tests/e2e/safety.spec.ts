import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({
  trace: "off",
  permissions: ["geolocation"],
  geolocation: { latitude: 34.0151, longitude: 71.5249, accuracy: 20 },
});

async function signIn(page: Page, role: "patient" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("a patient saves an emergency contact and a home location", async ({
  page,
}) => {
  test.setTimeout(180000);
  await signIn(page, "patient");
  await page.goto("/dashboard/profile");
  const first = page.locator(".security-item", { hasText: "Contact 1" });
  await first.getByLabel("Name").fill("Omar Khan");
  await first.getByLabel("Relationship").fill("Son");
  await first.getByLabel("Phone").fill("+92 300 0000001");
  await first
    .getByRole("button", { name: /contact/i })
    .first()
    .click();
  await expect(page.getByRole("status").first()).toBeVisible();
  await expect(
    page.locator(".security-item", { hasText: "Contact 1" }).getByLabel("Name"),
  ).toHaveValue("Omar Khan");
  await page.getByRole("button", { name: /current location/ }).click();
  await expect(page.getByText("Home location saved.")).toBeVisible();
});

// Needs the seeded visit that starts about 20 minutes after `npm.cmd run local:seed-care`.
test("an SOS from a visit reaches the top of the admin concerns queue", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  await signIn(page, "patient");
  await page.goto("/dashboard/bookings");
  const links = await page
    .locator('a[href^="/dashboard/bookings/"]')
    .evaluateAll((as) =>
      as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!),
    );
  let found = false;
  for (const href of links) {
    await page.goto(href);
    if (
      await page.getByRole("button", { name: "SOS — I need help" }).isVisible()
    ) {
      found = true;
      break;
    }
  }
  expect(found, "a visit inside the SOS window (run the demo seed first)").toBe(
    true,
  );
  await page.getByRole("button", { name: "SOS — I need help" }).click();
  await page.getByRole("button", { name: "Send alert" }).click();
  await expect(page.getByText(/Alert sent to the care team at/)).toBeVisible({
    timeout: 30000,
  });
  await expect(
    page.getByRole("link", { name: /Call Rescue 1122/ }),
  ).toHaveAttribute("href", "tel:1122");

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, "admin");
  await admin.goto("/dashboard/concerns");
  await expect(
    admin.locator('a[href^="/dashboard/concerns/"]').first(),
  ).toContainText("SOS · Safety concern");
  await adminContext.close();
});
