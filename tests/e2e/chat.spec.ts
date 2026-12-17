import { continueWhenFree } from "./wizard-helpers";
import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "provider") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

function visitTime(): string {
  const days = 40 + Math.floor(Math.random() * 35);
  const hour = 9 + Math.floor(Math.random() * 8);
  const local = new Date(Date.now() + days * 86400000 + 5 * 3600000);
  return `${local.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

test("patient and professional chat on an accepted visit", async ({
  page,
  browser,
}) => {
  test.setTimeout(300000);
  await signIn(page, "patient");
  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Service area", { exact: true }).fill("Peshawar");
  await page
    .getByLabel("Visit address", { exact: true })
    .fill("Synthetic chat test address");
  // Earlier runs leave confirmed visits with the demo nurse, so retry until she is free.
  await continueWhenFree(page, /Sara Ahmed/, visitTime);
  await page.getByLabel(/Sara Ahmed/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Send visit request" }).click();
  await expect(page.getByRole("status")).toContainText("Request sent");
  const visitUrl = page.url().split("?")[0];

  const providerContext = await browser.newContext();
  const pro = await providerContext.newPage();
  await signIn(pro, "provider");
  await pro.goto(visitUrl);
  await pro.getByRole("button", { name: "Accept visit" }).click();
  await expect(
    pro.getByText("Confirmed", { exact: true }).first(),
  ).toBeVisible();

  await page.goto(visitUrl);
  // The chat box (the visit's "Report a concern" menus also mention messages).
  await page
    .getByRole("textbox", { name: "Message" })
    .fill("Salaam, the gate is on the left side.");
  await page.getByRole("button", { name: "Send" }).click();
  await expect(
    page.getByText("Salaam, the gate is on the left side."),
  ).toBeVisible();

  await pro.goto(visitUrl);
  await expect(
    pro.getByText("Salaam, the gate is on the left side."),
  ).toBeVisible();
  await pro
    .getByRole("textbox", { name: "Message" })
    .fill("Thank you, see you then.");
  await pro.getByRole("button", { name: "Send" }).click();

  // The patient's open chat picks up the reply without reloading.
  await expect(page.getByText("Thank you, see you then.")).toBeVisible({
    timeout: 20000,
  });
  await providerContext.close();
});
