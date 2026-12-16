import { test, expect, type Page } from "@playwright/test";
test.use({ trace: "off" });

/** Stops at Google's door: records where the browser was sent and never contacts Google. */
async function googleRequest(page: Page, click: () => Promise<void>) {
  let target = "";
  await page.route(/accounts\.google\.com/, (route) => {
    target = route.request().url();
    return route.fulfill({ status: 200, body: "stopped before Google" });
  });
  await click();
  await expect.poll(() => target, { timeout: 30000 }).not.toBe("");
  return new URL(target);
}

test("Continue with Google asks only for name, email and photo and returns to CareAtHome", async ({
  page,
}) => {
  await page.goto("/auth");
  const google = page.getByRole("button", { name: "Continue with Google" });
  test.skip(
    !(await google.count()),
    "Google sign-in is not configured on this server",
  );
  const url = await googleRequest(page, () => google.click());
  expect(url.searchParams.get("scope")?.split(" ").sort()).toEqual([
    "email",
    "openid",
    "profile",
  ]);
  expect(url.searchParams.get("redirect_uri")).toMatch(
    /\/api\/auth\/callback\/google$/,
  );
  expect(url.searchParams.get("prompt")).toBe("select_account");
  expect(await page.context().cookies()).not.toContainEqual(
    expect.objectContaining({ name: "cah_signup_role" }),
  );
});

test("creating an account with Google needs the privacy agreement and fixes the chosen role", async ({
  page,
}) => {
  await page.goto("/auth?mode=register");
  const google = page.getByRole("button", { name: "Continue with Google" });
  test.skip(
    !(await google.count()),
    "Google sign-in is not configured on this server",
  );
  await google.click();
  await expect(
    page.getByText("Agree to the privacy notice to create an account."),
  ).toBeVisible();
  await page.getByLabel(/Care professional/).check();
  await page
    .getByLabel("If you're a care professional")
    .selectOption("physiotherapist");
  await page.getByRole("checkbox").check();
  await googleRequest(page, () =>
    page.getByRole("button", { name: "Continue with Google" }).click(),
  );
  const role = (await page.context().cookies()).find(
    (c) => c.name === "cah_signup_role",
  );
  expect(role?.httpOnly).toBe(true);
  expect(role?.value).toMatch(/^provider\.physiotherapist\.\d+\./);
});
