import { randomBytes } from "node:crypto";

import { runSeed } from "./helpers";

/** Fresh admin E2E user for each run; the password lives only in the process env. */
export default async function globalSetup(): Promise<void> {
  if (!process.env.ADMIN_ELEVATION_E2E_DATABASE_URL) {
    throw new Error("ADMIN_ELEVATION_E2E_DATABASE_URL is required (dss_asb_test only)");
  }
  process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD ??= `${randomBytes(12).toString("hex")}Aa1!x`;
  runSeed("seed");
  runSeed("reset-elevations");
}
