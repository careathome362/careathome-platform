import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "provider" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

// Needs the demo seed (npm.cmd run local:seed-care), which completes the demo nurse's checklist.
test("the demo nurse's checklist is complete and an administrator can review it", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  await signIn(page, "provider");
  await page.goto("/dashboard/profile");
  const checklist = page.locator("section.surface", {
    hasText: "Verification checklist",
  });
  // Match each row by its own title: every row's "Upload a new copy" menu lists all document types.
  for (const item of [
    "CNIC (front)",
    "CNIC (back)",
    "Police character certificate",
    "PNMC licence",
  ])
    await expect(
      checklist.locator(".security-item", {
        has: page.locator("strong", { hasText: item }),
      }),
    ).toContainText(/Accepted|Expiring soon/);
  await expect(page.getByText(/•••••-•••\d{4}-\d/)).toBeVisible();

  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, "admin");
  await admin.goto("/dashboard/providers?status=Verified");
  // The demo nurse's card (other verified professionals may be listed first).
  await admin
    .locator("section.surface", {
      has: admin.getByRole("heading", { name: /Sara Ahmed/ }),
    })
    .getByRole("link", { name: /Review documents and registration/ })
    .click();
  await expect(
    admin.getByRole("link", { name: /Check on PNMC/ }),
  ).toHaveAttribute("href", "https://online.pnmc.gov.pk/");
  await expect(
    admin.getByText("Registration number checked on the council register"),
  ).toBeVisible();
  await adminContext.close();

  await page.goto("/providers");
  await expect(
    page.getByText("ID, police certificate and PNMC licence checked").first(),
  ).toBeVisible();
});
