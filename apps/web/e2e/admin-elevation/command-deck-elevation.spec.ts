import { expect, test } from "@playwright/test";

import {
  API_GRAPHQL,
  elevate,
  login,
  lockButton,
  openCommandDeck,
  passwordField,
  resetAttemptLimiter,
  runSeed,
  submitPassword,
} from "./helpers";

test.describe("Command Deck administrative elevation (LOC-04E)", () => {
  test.beforeEach(async ({ page }) => {
    await resetAttemptLimiter();
    runSeed("reset-elevations");
    runSeed("grant-admin");
    await login(page);
  });

  test.afterEach(() => {
    runSeed("grant-admin");
  });

  test("eligible user without elevation confirms the password, then sees the shell", async ({ page }) => {
    await openCommandDeck(page);
    await expect(passwordField(page)).toBeVisible();

    await submitPassword(page, "definitely-wrong-password");
    await expect(page.locator("p[role=alert]")).toHaveText("Пароль невірний.");

    await elevate(page);
    await expect(passwordField(page)).toHaveCount(0);
  });

  test("manual lock returns to the gate and keeps the main session", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    await lockButton(page).click();
    await expect(passwordField(page)).toBeVisible();
    await expect(page.getByText("Адміністративний доступ заблоковано")).toBeVisible();
    expect(new URL(page.url()).pathname).toMatch(/^\/command-deck/);
  });

  test("five wrong passwords lock further attempts across sessions", async ({ page }) => {
    await openCommandDeck(page);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      await submitPassword(page, `wrong-${attempt}-password`);
      await expect(page.locator("p[role=alert]")).toHaveText("Пароль невірний.");
    }
    await submitPassword(page, "wrong-sixth-password");
    await expect(page.locator("p[role=alert]")).toHaveText(/Забагато невдалих спроб/);
  });

  test("idle expiry is reported by the server state", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    runSeed("expire-idle");
    await openCommandDeck(page);
    await expect(page.getByText(/бездіяльність/)).toBeVisible();
    await expect(passwordField(page)).toBeVisible();
  });

  test("absolute expiry is reported by the server state", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    runSeed("expire-absolute");
    await openCommandDeck(page);
    await expect(page.getByText(/вичерпано/)).toBeVisible();
  });

  test("an elevation in one tab opens the other tab, and a lock closes it", async ({ page }) => {
    await openCommandDeck(page);
    const second = await page.context().newPage();
    await openCommandDeck(second);
    await expect(passwordField(second)).toBeVisible();

    await elevate(page);
    await expect(lockButton(second)).toBeVisible({ timeout: 30_000 });

    await lockButton(second).click();
    await expect(passwordField(page)).toBeVisible({ timeout: 30_000 });
    await second.close();
  });

  test("revoked permission ends access to the Command Deck", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    runSeed("revoke-admin");
    const response = await page.goto("/command-deck");
    expect(response?.status()).toBe(404);
    await expect(lockButton(page)).toHaveCount(0);
  });

  test("a mutation without the CSRF token is rejected by the API", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    const cookies = await page.context().cookies();
    const access = cookies.find((item) => item.name.toLowerCase().includes("access"))?.value;
    expect(access).toBeTruthy();

    const response = await page.request.post(API_GRAPHQL, {
      headers: { Authorization: `Bearer ${access}` },
      data: { query: "mutation { lockAdminSession { elevated } }" },
    });
    const body = (await response.json()) as { errors?: Array<{ extensions?: { code?: string } }> };
    expect(body.errors?.[0]?.extensions?.code).toBe("FORBIDDEN");

    await openCommandDeck(page);
    await expect(lockButton(page)).toBeVisible();
  });
});
