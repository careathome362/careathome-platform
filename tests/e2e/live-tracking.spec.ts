import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Browser, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page, role: "patient" | "provider" | "admin") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

async function person(
  browser: Browser,
  role: "patient" | "provider",
  where?: { latitude: number; longitude: number },
) {
  const context = await browser.newContext(
    where ? { geolocation: where, permissions: ["geolocation"] } : {},
  );
  const page = await context.newPage();
  await signIn(page, role);
  return { context, page };
}

// Needs the seeded visit that starts about 20 minutes after `npm.cmd run local:seed-care`.
test("a patient follows their professional on the way, and sharing stops cleanly", async ({
  browser,
}) => {
  test.setTimeout(300000);
  const pro = await person(browser, "provider", {
    latitude: 34.0005,
    longitude: 71.5049,
  });
  await pro.page.goto("/dashboard/bookings?view=upcoming");
  const links = await pro.page
    .locator('a[href^="/dashboard/bookings/"]')
    .evaluateAll((as) =>
      as.map((a) => (a as HTMLAnchorElement).getAttribute("href")!),
    );
  let visit = "";
  for (const href of links) {
    await pro.page.goto(href);
    if (
      await pro.page.getByRole("button", { name: "I'm on the way" }).isVisible()
    ) {
      visit = href;
      break;
    }
  }
  expect(visit, "a confirmed visit within 3 hours").not.toBe("");
  await pro.page.getByRole("button", { name: "I'm on the way" }).click();
  await expect(pro.page.getByText(/Sharing your location with/)).toBeVisible();

  const patient = await person(browser, "patient");
  await patient.page.goto(visit);
  await expect(patient.page.getByText(/is on the way/)).toBeVisible();
  await expect(
    patient.page.getByRole("img", {
      name: "Map showing the professional and the visit address",
    }),
  ).toBeVisible();
  await expect(patient.page.getByText(/Updated|Last seen/)).toBeVisible();

  await pro.page.getByRole("button", { name: "Stop sharing" }).click();
  await expect(pro.page.getByText("Sharing has ended.")).toBeVisible();
  await patient.page.reload();
  await expect(patient.page.getByText("Live tracking")).toBeVisible();
  await expect(patient.page.getByText(/is on the way/)).toHaveCount(0);
  await pro.context.close();
  await patient.context.close();
});
