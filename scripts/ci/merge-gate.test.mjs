import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./require-full-evidence.sh", import.meta.url));
const valid = { EVENT: "pull_request", DRAFT: "false", MODE: "full",
  CLASSIFY: "success", QUALITY: "success", NATIVE: "success", CONTAINMENT: "success" };
const run = (env) => spawnSync("bash", [script], { env: { PATH: process.env.PATH, ...env } }).status;

test("only complete non-draft PR evidence passes", () => {
  assert.equal(run(valid), 0);
  for (const key of Object.keys(valid)) {
    const missing = { ...valid };
    delete missing[key];
    assert.equal(run(missing), 1, key);
    for (const value of ["", "skipped", "cancelled", "failure", "neutral"]) {
      assert.equal(run({ ...valid, [key]: value }), 1, key + ":" + value);
    }
  }
  for (const overrides of [{ DRAFT: "true" }, { MODE: "frontend" }, { MODE: "docs" },
    { EVENT: "push" }, { EVENT: "workflow_dispatch" }]) {
    assert.equal(run({ ...valid, ...overrides }), 1);
  }
});
