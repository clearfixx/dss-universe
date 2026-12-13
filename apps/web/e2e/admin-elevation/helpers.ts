import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import path from "node:path";

import { expect } from "@playwright/test";
import type { Page } from "@playwright/test";

export const SEED_SCRIPT = path.resolve(
  __dirname,
  "../../../../tools/agent-helpers/admin-elevation-e2e/seed.cjs",
);
export const API_GRAPHQL = "http://127.0.0.1:3131/api/graphql";
export const ADMIN_EMAIL = "asb.e2e@test.invalid";
/** Isolated test Redis (dss-loc-asb-test on 6380 unless overridden). */
export const REDIS_PORT = Number(process.env.ADMIN_ELEVATION_E2E_REDIS_PORT ?? 6380);

export function runSeed(command: string): void {
  execFileSync(process.execPath, [SEED_SCRIPT, command], {
    stdio: "pipe",
    env: process.env,
  });
}

/** Clears attempt counters and locks so every test starts from zero attempts. */
export async function resetAttemptLimiter(): Promise<void> {
  const requireFromApi = createRequire(path.resolve(__dirname, "../../../api/package.json"));
  const IORedis = requireFromApi("ioredis") as new (options: object) => {
    keys(pattern: string): Promise<string[]>;
    del(...keys: string[]): Promise<number>;
    quit(): Promise<unknown>;
  };
  const redis = new IORedis({ host: "127.0.0.1", port: REDIS_PORT, lazyConnect: false });
  try {
    const keys = await redis.keys("dss:admin-elevation:*");
    if (keys.length > 0) await redis.del(...keys);
  } finally {
    await redis.quit();
  }
}

export async function login(page: Page): Promise<void> {
  const password = process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD;
  if (!password) throw new Error("ADMIN_ELEVATION_E2E_USER_PASSWORD is not set by global setup");
  await page.goto("/login");
  await page.locator("input[name=email]").fill(ADMIN_EMAIL);
  await page.locator("input[name=password]").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"));
}

export const lockButton = (page: Page) =>
  page.getByRole("button", { name: "Заблокувати адміністрування" });

export const passwordField = (page: Page) => page.getByLabel("Поточний пароль");

/** Opens the Command Deck and waits until the server state is rendered. */
export async function openCommandDeck(page: Page): Promise<void> {
  await page.goto("/command-deck");
  await expect(
    lockButton(page).or(passwordField(page)),
  ).toBeVisible({ timeout: 60_000 });
}

export async function submitPassword(page: Page, value: string): Promise<void> {
  await passwordField(page).fill(value);
  await page.getByRole("button", { name: /Відкрити адміністрування|Перевірка/ }).click();
}

export async function elevate(page: Page): Promise<void> {
  const password = process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD ?? "";
  await submitPassword(page, password);
  await expect(lockButton(page)).toBeVisible({ timeout: 60_000 });
}
