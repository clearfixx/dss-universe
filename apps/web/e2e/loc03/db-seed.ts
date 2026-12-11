/**
 * Test-data helper for the LOC-03 browser suite. Delegates every write to the guarded
 * seed script (tools/agent-helpers/loc-03-e2e/seed-e2e.cjs), which refuses any database
 * other than dss_loc_test on 127.0.0.1:5635.
 */
import { execFileSync } from "node:child_process";
import path from "node:path";

export const SEED_SCRIPT = path.resolve(
  __dirname,
  "../../../../tools/agent-helpers/loc-03-e2e/seed-e2e.cjs",
);

export function runSeed(...args: string[]): void {
  execFileSync(process.execPath, [SEED_SCRIPT, ...args], {
    stdio: "pipe",
    env: process.env,
  });
}
