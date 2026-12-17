import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

/** Collects every policy refusal the browser reports on the page. */
function watchViolations(page: Page) {
  const seen: string[] = [];
  page.on("console", (m) => {
    if (
      /Content Security Policy|Refused to (execute|load|apply)/i.test(m.text())
    )
      seen.push(m.text());
  });
  return seen;
}

test("public pages run under the nonce policy without refusals", async ({
  page,
}) => {
  test.setTimeout(120000);
  const seen = watchViolations(page);
  for (const path of [
    "/",
    "/services",
    "/providers",
    "/help",
    "/privacy",
    "/auth",
  ]) {
    const res = await page.goto(path);
    const csp = res?.headers()["content-security-policy"] ?? "";
    expect(csp).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
    expect(csp).not.toMatch(/script-src[^;]*'unsafe-inline'/);
    await page.waitForLoadState("networkidle");
  }
  // The appearance script (inline, with the nonce) still ran.
  await expect(page.locator("html")).toHaveAttribute(
    "data-theme",
    /light|dark/,
  );
  expect(seen).toEqual([]);
});

test("a script slipped into the page without the nonce is refused", async ({
  page,
}) => {
  // Simulates stored cross-site scripting: the server's answer (and its policy) is kept, but a
  // script tag and an inline handler are added to the HTML on the way.
  await page.route("**/help", async (route) => {
    const response = await route.fetch();
    const body = (await response.text()).replace(
      "</body>",
      '<script>window.__injected = true</script><img src="x" onerror="window.__handler = true"></body>',
    );
    await route.fulfill({ response, body });
  });
  await page.goto("/help");
  await page.waitForLoadState("networkidle");
  const flags = await page.evaluate(() => {
    const w = window as unknown as {
      __injected?: boolean;
      __handler?: boolean;
    };
    return [w.__injected === true, w.__handler === true];
  });
  expect(flags).toEqual([false, false]);
});

test("the signed-in workspace works under the policy", async ({ page }) => {
  test.setTimeout(150000);
  const seen = watchViolations(page);
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("patient@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("patient"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
  for (const path of [
    "/dashboard",
    "/dashboard/bookings",
    "/dashboard/book",
    "/dashboard/progress",
    "/dashboard/notifications",
  ]) {
    await page.goto(path);
    await page.waitForLoadState("networkidle");
  }
  // Client navigation still works (scripts loaded through 'strict-dynamic').
  await page.getByRole("link", { name: /Help/ }).first().click();
  await expect(page).toHaveURL(/support|help/);
  expect(seen).toEqual([]);
});
