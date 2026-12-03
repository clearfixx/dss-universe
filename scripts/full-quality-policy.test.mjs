/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Full Quality Gate Verification
 * 📄 File: scripts/full-quality-policy.test.mjs
 *
 * 🎯 Purpose:
 * Guards disposable endpoints, complete results and browser environment isolation.
 *
 * 🧠 Responsibilities:
 * • rejects incomplete browser reports and unsafe database endpoints;
 * • preserves the safe browser allowlist and ordered verification plan.
 * • guards the native CI interpreter binding against automatic discovery drift.
 *
 * 🏗️ Architecture:
 * Test-only policy regressions; no service provisioning or runtime changes.
 *
 * ⚠️ Important:
 * Never relax retry/skip handling or expose API credentials to browser tasks.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { getFileInfo } from "prettier";
import FullQualityWebReporter from "./full-quality-web-reporter.mjs";

test("native CI passes the setup-python executable to the build", () => {
  const workflow = readFileSync(
    new URL("../.github/workflows/storage-native.yml", import.meta.url),
    "utf8",
  );
  const setup = workflow.match(
    /- uses: actions\/setup-python@v5[\s\S]*?(?=\n      -)/,
  )?.[0];
  const build = workflow.match(
    /- name: Build and verify real native capabilities[\s\S]*?(?=\n      -)/,
  )?.[0];
  assert.ok(setup && build, "native interpreter/build steps must exist");
  assert.match(setup, /\bid: python\b/);
  assert.match(setup, /python-version: 3\.14\.10\b/);
  assert.ok(
    build.includes("PYTHON: ${{ steps.python.outputs['python-path'] }}"),
  );
});

test("format policy excludes only the generated Next environment declaration", async () => {
  const ignorePath = fileURLToPath(
    new URL("../.prettierignore", import.meta.url),
  );
  for (const [path, ignored] of [
    ["apps/web/next-env.d.ts", true],
    ["apps/web/vitest.config.ts", false],
    ["apps/web/e2e/arrival.spec.ts", false],
  ]) {
    const info = await getFileInfo(
      fileURLToPath(new URL(`../${path}`, import.meta.url)),
      { ignorePath },
    );
    assert.equal(info.ignored, ignored, path);
  }
});
import {
  createBrowserEnvironment,
  createQualityEnvironment,
  qualitySteps,
} from "./full-quality-policy.mjs";

const valid = {
  DATABASE_URL: "postgresql://dss_test:dss_test@127.0.0.1:5435/dss_test",
};

test("alternate disposable port retains database identity and URL guards", () => {
  const url = valid.DATABASE_URL.replace(":5435/", ":15434/");
  assert.equal(
    createQualityEnvironment({ DATABASE_URL: url }).DATABASE_URL,
    url,
  );
  for (const invalid of [
    url.replace("127.0.0.1", "db.example"),
    url.replace("//dss_test:", "//other:"),
    url.replace(/dss_test$/, "production"),
    url + "?schema=public",
    url.replace(":15434/", ":15435/"),
  ])
    assert.throws(() => createQualityEnvironment({ DATABASE_URL: invalid }));
});
test("browser reporter rejects empty, skipped and retried runs", () => {
  for (const tests of [
    [],
    [{ expectedStatus: "passed", results: [{ status: "skipped" }] }],
    [
      {
        expectedStatus: "passed",
        results: [{ status: "failed" }, { status: "passed" }],
      },
    ],
  ]) {
    const reporter = new FullQualityWebReporter();
    reporter.onBegin({}, { allTests: () => tests });
    assert.deepEqual(reporter.onEnd({ status: "passed" }), {
      status: "failed",
    });
  }
  const reporter = new FullQualityWebReporter();
  reporter.onBegin(
    {},
    {
      allTests: () => [
        { expectedStatus: "passed", results: [{ status: "passed" }] },
      ],
    },
  );
  assert.equal(reporter.onEnd({ status: "passed" }), undefined);
});
test("accepts only prepared local disposable endpoints", () => {
  assert.equal(createQualityEnvironment(valid).REDIS_PORT, "6380");
  for (const port of ["5432", "5433", "6432"]) {
    assert.throws(() =>
      createQualityEnvironment({
        DATABASE_URL: valid.DATABASE_URL.replace("5435", port),
      }),
    );
  }
  for (const overrides of [
    { REDIS_HOST: "remote" },
    { REDIS_PORT: "6379" },
    { TEST_REDIS_PORT: "6379" },
    { TEST_REDIS_PORT: "6382" },
    { TEST_REDIS_PORT: "6381", REDIS_PORT: "6380" },
    { DATABASE_URL: `${valid.DATABASE_URL}?schema=public` },
  ])
    assert.throws(() => createQualityEnvironment({ ...valid, ...overrides }));
});
test("accepts a second disposable Redis instance for parallel agents", () => {
  const env = createQualityEnvironment({
    ...valid,
    TEST_REDIS_PORT: "6381",
    REDIS_PORT: "6381",
  });
  assert.equal(env.REDIS_PORT, "6381");
  assert.equal(env.TEST_REDIS_PORT, "6381");
});
test("browser environment excludes inherited secrets and disables reuse", () => {
  const env = createBrowserEnvironment({
    Path: "runtime",
    DATABASE_URL: "secret",
    JWT_ACCESS_SECRET: "secret",
    NODE_OPTIONS: "injection",
    CI: "",
    NEXT_PUBLIC_SECRET: "unexpected",
  });
  assert.deepEqual(env, {
    Path: "runtime",
    CI: "1",
    NODE_ENV: "development",
    DSS_WEB_TEST_PORT: "3100",
  });
});
test("full plan includes coverage, E2E and generation but never provisioning/reset", () => {
  const steps = qualitySteps("unique.json");
  assert.ok(steps.some((step) => step.join(" ") === "helpers:verify"));
  const native = steps.findIndex(
    (step) => step.join(" ") === "--filter @dss/storage native:verify",
  );
  assert.ok(native >= 0, "native lifecycle verification is mandatory");
  const coordination = steps.findIndex(
    (step) => step.join(" ") === "storage:coordination:verify",
  );
  assert.ok(
    coordination > native,
    "coordination requires the selected native toolchain",
  );
  assert.ok(
    coordination < steps.findIndex((step) => step.includes("--coverage")),
  );
  assert.ok(native < steps.findIndex((step) => step.includes("--coverage")));
  assert.ok(steps.some((step) => step.includes("--coverage")));
  assert.ok(steps.some((step) => step.includes("--outputFile=unique.json")));
  assert.ok(
    steps.findIndex(([step]) => step === "db:generate") <
      steps.findIndex(([step]) => step === "typecheck"),
  );
  assert.doesNotMatch(JSON.stringify(steps), /reset|install|db:deploy|db:push/);
});

test("browser CI builds workspace dependencies before starting smoke tests", () => {
  for (const [path, job] of [
    ["ci.yml", "web-e2e"],
    ["adaptive-ci-pilot.yml", "integration"],
  ]) {
    const workflow = readFileSync(
      new URL(`../.github/workflows/${path}`, import.meta.url),
      "utf8",
    );
    const lines = workflow.split("\n");
    const start = lines.indexOf(`  ${job}:`);
    assert.ok(start >= 0, path);
    const end = lines.findIndex(
      (line, index) => index > start && /^  [\\w-]+:$/.test(line),
    );
    const steps = lines.slice(start, end === -1 ? undefined : end);
    const install = steps.findIndex((line) =>
      line.includes("run: pnpm install --frozen-lockfile"),
    );
    const build = steps.findIndex((line) =>
      line.includes("run: pnpm exec turbo run build --filter=@dss/web^..."),
    );
    const smoke = steps.findIndex((line) =>
      line.includes("run: pnpm --filter @dss/web test:e2e"),
    );
    assert.ok(install >= 0 && build > install && smoke > build, path);
  }
});
