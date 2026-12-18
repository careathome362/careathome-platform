import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Browser, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "provider") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}
async function person(browser: Browser, role: "patient" | "provider") {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, role);
  return { context, page };
}

// The demo professional's account stands in for a family member: any CareAtHome account can follow.
test("a patient invites family, who follow their visits until access is removed", async ({
  browser,
}) => {
  test.setTimeout(300000);
  const patient = await person(browser, "patient");
  await patient.page.goto("/dashboard/family");
  // Start clean if an earlier run left the invitation behind.
  while (
    await patient.page
      .getByRole("button", { name: "Change" })
      .first()
      .isVisible()
  ) {
    await patient.page.getByRole("button", { name: "Change" }).first().click();
    await patient.page.getByRole("button", { name: "Remove access" }).click();
    await expect(patient.page.getByRole("status")).toContainText(
      "Access removed",
    );
  }
  await patient.page.getByLabel("Their email").fill("provider@careathome.test");
  await patient.page.getByLabel("Their name").fill("Synthetic Relative");
  await patient.page.getByLabel("Relationship (optional)").fill("Sister");
  await patient.page.getByRole("button", { name: "Save invitation" }).click();
  await expect(patient.page.getByRole("status")).toContainText(
    "Invitation saved",
  );
  await expect(patient.page.getByText("Invited ·")).toBeVisible();

  const family = await person(browser, "provider");
  await family.page.goto("/dashboard/family");
  await family.page.getByRole("button", { name: "Accept" }).click();
  await expect(family.page.getByRole("status")).toContainText(
    "Invitation accepted",
  );
  await family.page.getByRole("link", { name: /Open/ }).first().click();
  await expect(family.page.getByRole("heading", { level: 1 })).toContainText(
    "care",
  );
  await expect(
    family.page.getByRole("heading", { name: "Next visit" }),
  ).toBeVisible();
  await expect(family.page.getByText("Visit notes")).toHaveCount(0);

  // The patient allows care notes, then removes access.
  await patient.page.reload();
  await expect(patient.page.getByText("Can see your care ·")).toBeVisible();
  await patient.page.getByRole("button", { name: "Change" }).click();
  await patient.page.getByText("Visits, updates and care notes").last().click();
  await patient.page
    .getByRole("dialog")
    .getByRole("button", { name: "Change" })
    .click();
  await expect(patient.page.getByRole("status")).toContainText(
    "Access updated",
  );
  await family.page.reload();
  await expect(
    family.page.getByRole("heading", { name: "Visit notes" }),
  ).toBeVisible();

  await patient.page.getByRole("button", { name: "Change" }).click();
  await patient.page.getByRole("button", { name: "Remove access" }).click();
  await expect(patient.page.getByRole("status")).toContainText(
    "Access removed",
  );
  await family.page.reload();
  await expect(
    family.page.getByRole("heading", { name: "Next visit" }),
  ).toHaveCount(0);
  await patient.context.close();
  await family.context.close();
});
