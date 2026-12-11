import { randomBytes } from "node:crypto";

import { runSeed } from "./db-seed";

/** Resets the test data before every run, so each run starts from the same state. */
export default async function globalSetup(): Promise<void> {
  if (!process.env.LOC03_E2E_DATABASE_URL) {
    throw new Error("LOC03_E2E_DATABASE_URL is required (dss_loc_test only)");
  }
  process.env.LOC03_E2E_USER_PASSWORD ??= `${randomBytes(12).toString("hex")}Aa1!x`;
  runSeed("seed");
  runSeed("en-active", "true");
  runSeed("seed-user");
}
