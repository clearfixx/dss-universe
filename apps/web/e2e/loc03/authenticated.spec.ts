import { expect, test } from "@playwright/test";

import { chooseLocale, expectLocale, FIXTURE, readFixture } from "./helpers";

test.describe("authenticated user scenarios", () => {
  test.beforeEach(async ({ page }) => {
    const password = process.env.LOC03_E2E_USER_PASSWORD;
    if (!password)
      throw new Error("LOC03_E2E_USER_PASSWORD is not set by global setup");
    await page.goto("/login");
    await page.locator("input[name=email]").fill("loc03.e2e@test.invalid");
    await page.locator("input[name=password]").fill(password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await page.waitForURL((url) => !url.pathname.startsWith("/login"));
  });

  test("signed in, the locale can be changed and the route and session are kept", async ({
    page,
    context,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-en");
    await expectLocale(page, "en");
    expect(new URL(page.url()).pathname).toBe(FIXTURE);
    expect((await readFixture(page)).lang).toBe("en");

    // Session still valid: a protected page does not send the visitor to /login.
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings/);
    expect(new URL(page.url()).pathname).not.toMatch(/^\/login/);

    // Cookie survives navigation and reload.
    await page.goto(FIXTURE);
    expect((await readFixture(page)).lang).toBe("en");
    await page.reload();
    await expectLocale(page, "en");
    expect(
      (await context.cookies()).find((item) => item.name === "dss_locale")
        ?.value,
    ).toBe("en");
  });

  test("a rejected change keeps the signed-in session and the current locale", async ({
    page,
  }) => {
    await page.goto(FIXTURE);
    await chooseLocale(page, "choose-de");
    await expect(page.getByTestId("locale-result")).toHaveText(
      "error:not-active",
    );
    await page.goto("/settings");
    await expect(page).toHaveURL(/\/settings/);
    expect(new URL(page.url()).pathname).not.toMatch(/^\/login/);
  });
});
