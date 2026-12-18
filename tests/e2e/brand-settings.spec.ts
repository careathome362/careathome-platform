import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import sharp from "sharp";
test.use({ trace: "off" });

async function signIn(page: Page, role: "admin" | "patient") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

async function saveBrand(
  page: Page,
  values: { name: string; theme: string; notice: string; email: string },
) {
  await page.goto("/dashboard/brand");
  await page.getByLabel("Service name").fill(values.name);
  await page
    .locator(`input[name="p_theme"][value="${values.theme}"]`)
    .check({ force: true });
  await page.getByLabel("Site notice").fill(values.notice);
  await page.getByLabel("Support email").fill(values.email);
  await page.getByRole("button", { name: "Save brand" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /saved|Saved/ })
      .first(),
  ).toBeVisible();
}

async function setFeature(page: Page, name: string, on: boolean) {
  await page.goto("/dashboard/brand#features");
  const box = page.getByRole("checkbox", { name: new RegExp(name) });
  if (on) await box.check();
  else await box.uncheck();
  await page.getByRole("button", { name: "Save features" }).click();
  await expect(
    page
      .getByRole("status")
      .filter({ hasText: /saved|Saved/ })
      .first(),
  ).toBeVisible();
}

test("an administrator renames the service, changes its colour, logo and features, and every page follows", async ({
  browser,
}) => {
  test.setTimeout(240000);
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  await signIn(admin, "admin");
  try {
    await admin.goto("/dashboard/brand");
    await expect(
      admin.getByRole("heading", { name: "Brand and features" }),
    ).toBeVisible();
    const axe = await new AxeBuilder({ page: admin })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(axe.violations.map((v) => v.id)).toEqual([]);

    await saveBrand(admin, {
      name: "Sehat Ghar",
      theme: "ocean",
      notice: "Eid holidays: visits resume on Monday.",
      email: "help@sehat.test",
    });

    // A signed-out visitor sees the new name, colour, notice and contact straight away.
    const visitor = await browser.newPage();
    await visitor.goto("/");
    await expect(visitor.locator("header .brand")).toContainText("Sehat Ghar");
    await expect(visitor.locator("html")).toHaveAttribute(
      "data-brand",
      "ocean",
    );
    await expect(
      visitor.getByText("Eid holidays: visits resume on Monday."),
    ).toBeVisible();
    await expect(visitor.locator("footer")).toContainText("help@sehat.test");
    await expect(visitor).toHaveTitle(/Sehat Ghar/);
    await expect(visitor.locator("body")).not.toContainText("CareAtHome");
    const manifest = await (
      await visitor.request.get("/manifest.webmanifest")
    ).json();
    expect(manifest.name).toContain("Sehat Ghar");
    expect(manifest.theme_color).toBe("#1d4f91");
    await visitor.screenshot({ path: "test-results/brand-public.png" });

    // Upload a logo: it shows in the header and becomes the app icon.
    const logo = await sharp({
      create: {
        width: 400,
        height: 400,
        channels: 4,
        background: { r: 190, g: 30, b: 60, alpha: 1 },
      },
    })
      .png()
      .toBuffer();
    await admin.goto("/dashboard/brand#logo");
    await admin
      .locator('input[name="logo"]')
      .setInputFiles({ name: "logo.png", mimeType: "image/png", buffer: logo });
    await admin.getByRole("button", { name: "Upload logo" }).click();
    await expect(
      admin.getByText("The new logo is live on every page."),
    ).toBeVisible();
    await visitor.goto("/");
    const img = visitor.locator("header .brand img.brand-logo");
    await expect(img).toBeVisible();
    const src = await img.getAttribute("src");
    const served = await visitor.request.get(src!);
    expect(served.status()).toBe(200);
    expect(served.headers()["content-type"]).toBe("image/png");
    const icon = (
      await (await visitor.request.get("/manifest.webmanifest")).json()
    ).icons[0].src;
    expect(icon).toContain("/api/brand/logo");
    // Refuses something that is not an image.
    await admin.goto("/dashboard/brand#logo");
    await admin.locator('input[name="logo"]').setInputFiles({
      name: "logo.png",
      mimeType: "image/png",
      buffer: Buffer.from("<svg onload=alert(1)>"),
    });
    await admin.getByRole("button", { name: "Upload logo" }).click();
    await expect(
      admin.getByText(/Choose a PNG, JPEG, WebP or SVG logo/),
    ).toBeVisible();
    await admin.getByRole("button", { name: "Use the built-in mark" }).click();
    await expect(
      admin.getByText("Saved. The change is live on every page."),
    ).toBeVisible();
    await visitor.goto("/");
    await expect(visitor.locator("header .brand .brand-icon")).toBeVisible();

    // Messages off: patients lose the menu entry and the page explains.
    await setFeature(admin, "Messages", false);
    const patientContext = await browser.newContext();
    const patient = await patientContext.newPage();
    await signIn(patient, "patient");
    await expect(patient.locator(".sidebar")).toContainText("Sehat Ghar");
    await expect(
      patient.locator('.sidebar a[href="/dashboard/messages"]'),
    ).toHaveCount(0);
    await patient.goto("/dashboard/messages");
    await expect(
      patient.getByRole("heading", { name: "Not available right now" }),
    ).toBeVisible();
    await patient.screenshot({ path: "test-results/brand-workspace.png" });
    await setFeature(admin, "Messages", true);
    await patient.goto("/dashboard");
    await expect(
      patient.locator('.sidebar a[href="/dashboard/messages"]'),
    ).toHaveCount(1);

    // Professional sign-ups paused: the Join link goes and the form offers patients only.
    await setFeature(admin, "New professional sign-ups", false);
    await visitor.goto("/auth?mode=register&as=nurse");
    await expect(visitor.locator(".nav-join")).toHaveCount(0);
    await expect(
      visitor.locator('input[name="role"][value="provider"]'),
    ).toBeHidden();
    await setFeature(admin, "New professional sign-ups", true);
    await patientContext.close();
  } finally {
    await saveBrand(admin, {
      name: "CareAtHome",
      theme: "emerald",
      notice: "",
      email: "",
    });
    await admin.goto("/dashboard/brand");
    await adminContext.close();
  }
});
