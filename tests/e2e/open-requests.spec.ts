import { finishSyntheticSignIn } from "./otp-helpers";
import { demoPassword } from "./demo-passwords";
import { continueWhenFree } from "./wizard-helpers";
import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

const rupees = (amount: string) => new RegExp("Rs\\s?" + amount);

async function signIn(page: Page, role: "patient" | "provider") {
  await page.goto("/auth");
  await page.getByLabel("Email address").fill(role + "@careathome.test");
  await page.getByLabel("Password", { exact: true }).fill(demoPassword(role));
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await finishSyntheticSignIn(page);
  await expect(page).toHaveURL(/dashboard/, { timeout: 90000 });
}

/** A wall-clock time in Asia/Karachi (UTC+5), weeks ahead so cancelling is never late. */
function visitTime(): string {
  const days = 20 + Math.floor(Math.random() * 60);
  const hour = 9 + Math.floor(Math.random() * 8);
  const local = new Date(Date.now() + days * 86400000 + 5 * 3600000);
  return `${local.toISOString().slice(0, 10)}T${String(hour).padStart(2, "0")}:00`;
}

test("an open request: post with a price, get an offer, choose it, then a cancellation re-opens it", async ({
  page,
  browser,
}) => {
  test.setTimeout(420000);
  const address = "Synthetic open request address " + Date.now();

  // The patient posts an open request at Rs 3,700 (standard Rs 3,500).
  await signIn(page, "patient");
  await page.goto("/dashboard/new");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByLabel("Date and time").fill(visitTime());
  await page.getByLabel("Service area", { exact: true }).fill("Peshawar");
  await page.getByLabel("Visit address", { exact: true }).fill(address);
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(
    page.getByRole("radio", { name: /Get offers from professionals near you/ }),
  ).toBeChecked();
  const raise = page.getByRole("button", { name: "Raise the price by Rs 100" });
  await raise.click();
  await raise.click();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  // The review step: the price the patient posts, against the standard price.
  await expect(page.locator(".detail-list")).toContainText(rupees("3,700"));
  await page
    .getByRole("button", { name: /^Post request \(open for 60 minutes\)/ })
    .click();
  await expect(page).toHaveURL(/\/dashboard\/bookings\/[0-9a-f-]{36}/, {
    timeout: 60000,
  });
  const visitUrl = page.url().split("?")[0];
  await expect(page.getByText("Getting offers").first()).toBeVisible();
  await expect(page.getByText(/Waiting for offers/)).toBeVisible();

  // The nurse opens it (as from the email link): no address, her own price with a note.
  const nurseContext = await browser.newContext();
  const nurse = await nurseContext.newPage();
  await signIn(nurse, "provider");
  await nurse.goto(visitUrl);
  await expect(
    nurse.getByRole("heading", { name: "Open requests near you" }),
  ).toBeVisible();
  await expect(nurse.getByText(rupees("3,700")).first()).toBeVisible();
  await expect(nurse.getByText(address)).toHaveCount(0);
  await nurse.getByText("Offer my price", { exact: true }).click();
  const offerForm = nurse.locator("details[open]");
  for (let i = 0; i < 3; i++)
    await offerForm
      .getByRole("button", { name: "Raise the price by Rs 100" })
      .click();
  await offerForm
    .getByLabel("A short note for the patient (optional)")
    .fill("Can bring a BP machine");
  await offerForm.getByRole("button", { name: "Send offer" }).click();
  await expect(nurse.getByText(/Your offer: Rs\s?4,000/)).toBeVisible({
    timeout: 30000,
  });

  // The patient sees the offer and chooses it: confirmed at once, at the agreed price.
  await page.goto(visitUrl);
  await expect(page.getByText("Can bring a BP machine")).toBeVisible({
    timeout: 30000,
  });
  await page.getByRole("button", { name: /^Choose · Rs\s?4,000/ }).click();
  await expect(page.getByText("Confirmed").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByText(rupees("4,000")).first()).toBeVisible();

  // Now confirmed with her, the nurse sees the address.
  await nurse.goto(visitUrl);
  await expect(nurse.getByText(address).first()).toBeVisible({
    timeout: 30000,
  });

  // She can't make it after all: the request goes straight back out to others.
  await nurse.getByText("I can't make this visit", { exact: true }).click();
  await nurse
    .locator(".cancel-sheet")
    .getByLabel("Reason")
    .selectOption("transport");
  await expect(
    nurse.getByText(/visit goes back out to other professionals/),
  ).toBeVisible();
  await nurse
    .getByRole("button", { name: "Cancel visit", exact: true })
    .click();
  // Wait for the cancellation to be saved before looking from the patient side.
  await expect(nurse).toHaveURL(/message=/, { timeout: 30000 });
  await page.goto(visitUrl);
  await expect(page.getByText("Getting offers").first()).toBeVisible({
    timeout: 30000,
  });

  // The patient cancels the re-opened request for free (also keeps the demo account tidy).
  await page.getByText("Cancel this request", { exact: true }).click();
  await page
    .locator(".cancel-sheet")
    .getByLabel("Reason")
    .selectOption("found_other_care");
  await expect(page.getByText("Cancelling a request is free.")).toBeVisible();
  await page
    .getByRole("button", { name: "Cancel request", exact: true })
    .click();
  await expect(page.getByText("Cancelled").first()).toBeVisible({
    timeout: 30000,
  });
  await nurseContext.close();
});

test("a private request: the chosen professional offers her own price and the patient accepts it", async ({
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
    .fill("Synthetic private request address " + Date.now());
  await continueWhenFree(page, /Sara Ahmed/, visitTime);
  await page.getByLabel(/Sara Ahmed/).check();
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await page.getByRole("button", { name: "Send visit request" }).click();
  await expect(page.getByRole("status")).toContainText("Request sent");
  const visitUrl = page.url().split("?")[0];

  // The nurse offers Rs 3,800 instead of accepting the standard Rs 3,500.
  const nurseContext = await browser.newContext();
  const nurse = await nurseContext.newPage();
  await signIn(nurse, "provider");
  await nurse.goto(visitUrl);
  await nurse.getByText("Offer my price", { exact: true }).click();
  const offerForm = nurse.locator("details[open]");
  for (let i = 0; i < 3; i++)
    await offerForm
      .getByRole("button", { name: "Raise the price by Rs 100" })
      .click();
  await offerForm.getByRole("button", { name: "Send offer" }).click();
  await expect(nurse).toHaveURL(/message=/, { timeout: 30000 });

  // The patient sees her offer on the visit page and chooses it: confirmed at Rs 3,800.
  await page.goto(visitUrl);
  await page.getByRole("button", { name: /^Choose · Rs\s?3,800/ }).click();
  await expect(page.getByText("Confirmed").first()).toBeVisible({
    timeout: 30000,
  });
  await expect(page.getByText(rupees("3,800")).first()).toBeVisible();

  // Tidy the demo account: cancel for free (weeks ahead).
  await page.getByText("Cancel this visit", { exact: true }).click();
  await page
    .locator(".cancel-sheet")
    .getByLabel("Reason")
    .selectOption("plans_changed");
  await page.getByRole("button", { name: "Cancel visit", exact: true }).click();
  await expect(page.getByText("Cancelled").first()).toBeVisible({
    timeout: 30000,
  });
  await nurseContext.close();
});
