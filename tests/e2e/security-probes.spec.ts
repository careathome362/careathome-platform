// Security test (Dec 18): a signed-in patient pokes at other people's things through the browser.
import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect } from "@playwright/test";
test.use({ trace: "off" });

test("a patient cannot open other people's data, and family names are shown as plain text", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("patient@careathome.test");
  await page
    .getByLabel("Password", { exact: true })
    .fill(demoPassword("patient"));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
  const me = (await (await page.request.get("/api/auth/get-session")).json())
    .user.id as string;
  const other = "00000000-0000-4000-8000-000000000001";

  // Following someone who never invited you shows nothing of theirs.
  for (const patient of [other, me]) {
    await page.goto(`/dashboard/family?patient=${patient}`);
    await expect(page.locator("#content")).toBeVisible();
    await expect(page.locator("#content")).not.toContainText(
      /Next visit|Coming up/,
    );
  }
  // Files, photos, receipts and reports of others are refused.
  for (const path of [
    `/api/photos/${other}`,
    `/api/credentials/${other}`,
    `/api/payments/${other}/receipt`,
    `/api/reports/${other}/pdf`,
  ]) {
    const r = await page.request.get(path);
    expect([401, 403, 404], path).toContain(r.status());
  }
  // The data download refuses a request started from another site.
  const forged = await page.request.post("/api/account/export", {
    headers: { "sec-fetch-site": "cross-site", origin: "https://evil.example" },
  });
  expect(forged.status()).toBe(403);
  // Admin-only pages stay closed.
  await page.goto("/dashboard/search?q=khan");
  await expect(
    page.getByRole("heading", { name: "This page isn’t available." }),
  ).toBeVisible();

  // A family name that looks like HTML is shown as text, never run.
  await page.goto("/dashboard/family");
  const evil = `<img src=x onerror="document.title='owned'">`;
  const form = page.locator("form").filter({
    has: page.getByRole("button", { name: "Save invitation" }),
  });
  await form.getByLabel("Their email").fill(`probe-${Date.now()}@example.test`);
  await form.getByLabel("Their name").fill(evil);
  await form.getByRole("button", { name: "Save invitation" }).click();
  await expect(page.getByText(evil).first()).toBeVisible();
  expect(await page.title()).not.toBe("owned");
  expect(await page.locator("#content img[src='x']").count()).toBe(0);
  // Tidy up: remove the probe invitation.
  await page.getByRole("button", { name: "Change" }).last().click();
  await page.getByRole("button", { name: "Remove access" }).last().click();
  await expect(page.getByText(evil)).toHaveCount(0);
});
