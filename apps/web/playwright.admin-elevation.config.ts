/**
 * LOC-04E browser suite: real API on an isolated test database and Redis, plus
 * the web app. Dedicated ports (3130 web, 3131 API) avoid the web smoke suite.
 * Run with: pnpm exec playwright test -c playwright.admin-elevation.config.ts
 */
import path from "node:path";

import { defineConfig, devices } from "@playwright/test";

const WEB_PORT = 3130;
const REDIS_PORT = process.env.ADMIN_ELEVATION_E2E_REDIS_PORT ?? "6380";
const API_PORT = 3131;
const REPO_API = path.resolve(__dirname, "../api");

export default defineConfig({
  testDir: "./e2e/admin-elevation",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  timeout: 120_000,
  globalSetup: "./e2e/admin-elevation/global-setup.ts",
  use: {
    baseURL: `http://127.0.0.1:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node dist/src/main.js",
      cwd: REPO_API,
      url: `http://127.0.0.1:${API_PORT}/api/graphql`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        PORT: String(API_PORT),
        // The API must use the same isolated database as the seed. Without
        // this, dotenv falls back to apps/api/.env (another project's database).
        DATABASE_URL: process.env.ADMIN_ELEVATION_E2E_DATABASE_URL ?? "",
        REDIS_HOST: "127.0.0.1",
        REDIS_PORT,
        WEB_ORIGINS: `http://127.0.0.1:${WEB_PORT}`,
      },
    },
    {
      command: `pnpm exec next dev --hostname 127.0.0.1 --port ${WEB_PORT}`,
      url: `http://127.0.0.1:${WEB_PORT}/login`,
      reuseExistingServer: false,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SITE_URL: `http://127.0.0.1:${WEB_PORT}`,
        NEXT_PUBLIC_API_URL: `http://127.0.0.1:${API_PORT}/api`,
        NEXT_PUBLIC_GRAPHQL_URL: `http://127.0.0.1:${API_PORT}/api/graphql`,
      },
    },
  ],
});
