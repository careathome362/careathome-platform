import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

async function signIn(page: Page) {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("provider@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("provider"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

test("a sign-in that has not passed the email code cannot add a fingerprint", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("provider@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("provider"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/auth\/email-code/, { timeout: 90000 });
  // Password only: the session exists but the email code is still missing.
  const options = await page.request.get(
    "/api/auth/passkey/generate-register-options",
  );
  expect(options.status()).toBe(403);
  expect(await options.text()).toContain(
    "Finish signing in with your email code first.",
  );
});

test("a professional adds a fingerprint sign-in and uses it without an email code", async ({
  page,
}) => {
  test.setTimeout(240000);
  // A virtual authenticator stands in for the phone's fingerprint sensor.
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await signIn(page);
  await page.goto("/dashboard/settings#sign-in");
  const panel = page.locator("#sign-in");
  await panel
    .getByRole("button", { name: "Add fingerprint or face sign-in" })
    .click();
  await expect(panel).toContainText("1 saved on your devices", {
    timeout: 30000,
  });

  await page.getByRole("button", { name: /^Account menu for / }).click();
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await expect(page).toHaveURL(/\/auth/);
  await page.goto("/auth");
  await page
    .getByRole("button", { name: "Sign in with fingerprint or face" })
    .click();
  await expect(page).toHaveURL(/\/dashboard$/, { timeout: 60000 });
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Hello");

  // Leave the demo account as it was.
  await page.goto("/dashboard/settings#sign-in");
  await panel.getByRole("button", { name: "Remove" }).first().click();
  await expect(panel).toContainText("Not set up yet");
});

test("an administrator can add fingerprint sign-in only straight after an authenticator sign-in", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("admin@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("admin"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
  await page.goto("/dashboard/settings#sign-in");
  const panel = page.locator("#sign-in");
  // The passkey rows are shown to administrators now…
  await expect(panel.getByText("Fingerprint or face sign-in")).toBeVisible();
  // …but this session did not use the authenticator, so adding one is refused, in the page and on the server.
  await expect(
    panel.getByRole("button", { name: "Add fingerprint or face sign-in" }),
  ).toHaveCount(0);
  await expect(panel.getByText(/authenticator code/)).toBeVisible();
  const options = await page.request.get(
    "/api/auth/passkey/generate-register-options",
  );
  expect(options.status()).toBe(403);
});
