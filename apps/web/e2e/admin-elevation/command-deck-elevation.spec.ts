import { expect, test } from "@playwright/test";

import { execFileSync } from "node:child_process";
import path from "node:path";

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

const COMPOSE_FILE = path.resolve(__dirname, "../../../../docker-compose.test.yml");
const COMPOSE_PROJECT = "dss-loc-asb-test";

function setRedis(state: "start" | "stop"): void {
  execFileSync("docker", ["compose", "-p", COMPOSE_PROJECT, "-f", COMPOSE_FILE, state, "redis-test"], {
    stdio: "pipe",
  });
}

async function protectedGraphql(page: import("@playwright/test").Page, query: string) {
  const cookies = await page.context().cookies();
  const access = cookies.find((item) => item.name.toLowerCase().includes("access"))?.value;
  if (!access) throw new Error("access cookie missing");
  const csrfResponse = await page.request.post(API_GRAPHQL, {
    headers: { Authorization: `Bearer ${access}` },
    data: { query: "query { adminCsrfToken { token } }" },
  });
  const csrf = ((await csrfResponse.json()) as { data?: { adminCsrfToken?: { token?: string } } })
    .data?.adminCsrfToken?.token;
  const response = await page.request.post(API_GRAPHQL, {
    headers: { Authorization: `Bearer ${access}`, "x-dss-admin-csrf": csrf ?? "" },
    data: { query },
  });
  return (await response.json()) as {
    data?: Record<string, unknown> | null;
    errors?: Array<{ extensions?: { code?: string } }>;
  };
}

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

  test("re-elevation after a manual lock requires the password again", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);
    await lockButton(page).click();
    await expect(passwordField(page)).toBeVisible();

    await elevate(page);
    await expect(lockButton(page)).toBeVisible();
    await expect(passwordField(page)).toHaveCount(0);
  });

  test("logout ends the administrative session and the next login needs the password", async ({ page }) => {
    await openCommandDeck(page);
    await elevate(page);

    await page.getByRole("button", { name: "Вийти" }).click();
    await page.waitForURL((url) => url.pathname.startsWith("/login"));

    await login(page);
    await openCommandDeck(page);
    await expect(passwordField(page)).toBeVisible();
    await expect(lockButton(page)).toHaveCount(0);
  });

  test("an unavailable elevation store fails closed and recovers after restart", async ({ page }) => {
    await openCommandDeck(page);
    setRedis("stop");
    try {
      await submitPassword(page, process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD ?? "");
      await expect(page.locator("p[role=alert]")).toHaveText(
        "Адміністративний доступ тимчасово недоступний.",
        { timeout: 60_000 },
      );
      await expect(lockButton(page)).toHaveCount(0);
    } finally {
      setRedis("start");
    }
    await submitPassword(page, process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD ?? "");
    await expect(lockButton(page)).toBeVisible({ timeout: 60_000 });
  });

  test("a protected operation is accepted while elevated and refused after the lock", async ({ page }) => {
    const mutation = `mutation {
      updateForumRankingSettings(input: { hotGravitySeconds: 86400, hotReplyWeight: 2 }) {
        hotReplyWeight
      }
    }`;
    await openCommandDeck(page);
    await elevate(page);

    const allowed = await protectedGraphql(page, mutation);
    expect(allowed.errors).toBeUndefined();
    expect(allowed.data).toEqual({ updateForumRankingSettings: { hotReplyWeight: 2 } });

    await lockButton(page).click();
    await expect(passwordField(page)).toBeVisible();
    const refused = await protectedGraphql(page, mutation);
    expect(refused.errors?.[0]?.extensions?.code).toBe("ADMIN_ELEVATION_REQUIRED");
    expect(refused.data?.updateForumRankingSettings ?? null).toBeNull();
  });
});
