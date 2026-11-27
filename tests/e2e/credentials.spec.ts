import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { test, expect } from "@playwright/test";
test.use({ trace: "off" });

test("provider uploads a full 5 MiB private credential and rejects disguised content", async ({
  page,
}) => {
  test.setTimeout(240000);
  const password = demoPassword("provider");
  await page.goto("/auth");
  await page.getByLabel("Email address").fill("provider@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/);
  await page.goto("/dashboard/profile");
  // Checklist rows have their own "Upload a new copy" forms; this test uses the general one.
  const other = page.locator("section.surface", {
    has: page.getByRole("heading", { name: "Other documents" }),
  });
  const label = "Synthetic hosted credential " + Date.now();
  await other.getByLabel("Document label").fill(label);
  await other
    .getByLabel(/^Expiry date/)
    .fill(new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10));
  const bytes = Buffer.alloc(5 * 1024 * 1024, 32);
  bytes.write("%PDF-1.4\nSynthetic maximum-size transfer check\n%%EOF");
  await other.getByLabel(/PDF, JPEG or PNG/).setInputFiles({
    name: "synthetic.pdf",
    mimeType: "application/pdf",
    buffer: bytes,
  });
  await other
    .getByRole("button", { name: "Upload document", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "submitted for review",
    { timeout: 120000 },
  );
  const item = page.locator(".activity-item").filter({ hasText: label });
  await expect(item).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await item.getByRole("link", { name: /Open private document/ }).click();
  const download = await downloadPromise;
  expect(await download.failure()).toBeNull();
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream!) chunks.push(Buffer.from(chunk));
  expect(Buffer.concat(chunks).equals(bytes)).toBe(true);
  await other.getByLabel("Document label").fill("Rejected disguised document");
  await other
    .getByLabel(/^Expiry date/)
    .fill(new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10));
  await other.getByLabel(/PDF, JPEG or PNG/).setInputFiles({
    name: "disguised.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("This is not a PDF"),
  });
  await other
    .getByRole("button", { name: "Upload document", exact: true })
    .click();
  await expect(page.getByRole("status")).toContainText(
    "File content does not match",
  );
});
