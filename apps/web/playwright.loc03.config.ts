/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Test Infrastructure
 * 📄 File: apps/web/playwright.loc03.config.ts
 *
 * 🎯 Purpose:
 * Browser acceptance for LOC-03 against a REAL Web (production build) and a REAL
 * Nest API on an isolated test database. Separate from the default smoke config,
 * which uses stub APIs.
 *
 * ⚠️ Important:
 * • No webServer is started here. The operator starts the API and the Web servers
 *   (commands in docs/development/LOC_03_E2E_RESULTS.md) against dss_loc_test.
 * • globalSetup refuses anything but the disposable test database and generates the
 *   test user password for each run (never stored in the repository).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e/loc03",
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  timeout: 120_000,
  globalSetup: "./e2e/loc03/global-setup.ts",
  use: {
    baseURL: process.env.LOC03_WEB_URL ?? "http://127.0.0.1:3102",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
