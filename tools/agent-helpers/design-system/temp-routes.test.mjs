// Run: node --test tools/agent-helpers/design-system/temp-routes.test.mjs
// Every scenario works in an isolated OS temp directory; the real working copy is never touched.
import assert from "node:assert/strict";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { createTempRoutes, withTempRoutes } from "./temp-routes.mjs";

let root, appDir, routes;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "temp-routes-"));
  appDir = join(root, "app"); mkdirSync(appDir);
  const a = join(root, "a.tsx"), b = join(root, "b.tsx");
  writeFileSync(a, "A"); writeFileSync(b, "B");
  routes = [["ds-one", a], ["ds-two", b]];
});
afterEach(() => { process.exitCode = 0; rmSync(root, { recursive: true, force: true }); });
const listing = () => readdirSync(appDir).sort();
const quiet = () => {};
const okLaunch = async () => ({ close: async () => {} });

describe("temp-routes", () => {
  it("both absent: installs, then cleanup leaves nothing (and can run again)", () => {
    for (let i = 0; i < 2; i++) {
      const temp = createTempRoutes(appDir, routes);
      temp.install();
      assert.deepEqual(listing(), ["ds-one", "ds-two"]);
      assert.equal(existsSync(join(appDir, "ds-one", "page.tsx")), true);
      temp.cleanup();
      assert.deepEqual(listing(), []);
    }
  });

  for (const [label, existing] of [["first", ["ds-one"]], ["second", ["ds-two"]], ["both", ["ds-one", "ds-two"]]]) {
    it(`${label} directory exists: refuses without any change`, () => {
      for (const name of existing) { mkdirSync(join(appDir, name)); writeFileSync(join(appDir, name, "mine.txt"), "keep"); }
      const before = listing();
      const temp = createTempRoutes(appDir, routes);
      assert.throws(() => temp.install(), /already exist/);
      temp.cleanup();
      assert.deepEqual(listing(), before);
      for (const name of existing) assert.equal(existsSync(join(appDir, name, "mine.txt")), true);
      for (const name of ["ds-one", "ds-two"]) if (!existing.includes(name)) assert.equal(existsSync(join(appDir, name)), false);
    });
  }

  it("directory appearing between check and creation is not adopted or removed", () => {
    const racing = (path) => { mkdirSync(path); mkdirSync(path); }; // second call = EEXIST like a lost race
    const temp = createTempRoutes(appDir, routes, { mkdir: racing });
    assert.throws(() => temp.install(), { code: "EEXIST" });
    temp.cleanup();
    // the first directory was created by the injected mkdir's first call and is tracked only after success -> untracked, so left alone
    assert.ok(existsSync(join(appDir, "ds-one")));
  });

  it("second route creation fails: first own route is cleaned", () => {
    let calls = 0;
    const temp = createTempRoutes(appDir, routes, { mkdir: (p) => { if (++calls === 2) throw new Error("boom"); mkdirSync(p); } });
    assert.throws(() => temp.install(), /boom/);
    temp.cleanup();
    assert.deepEqual(listing(), []);
  });

  it("copy failure: own resources cleaned", () => {
    let calls = 0;
    const temp = createTempRoutes(appDir, routes, { copyFile: (s, d, f) => { if (++calls === 2) throw new Error("copy failed"); copyFileSync(s, d, f); } });
    assert.throws(() => temp.install(), /copy failed/);
    temp.cleanup();
    assert.deepEqual(listing(), []);
  });

  it("foreign file is preserved and reported; own files removed", () => {
    const temp = createTempRoutes(appDir, routes);
    temp.install();
    writeFileSync(join(appDir, "ds-one", "foreign.txt"), "not ours");
    const report = temp.cleanup();
    assert.equal(existsSync(join(appDir, "ds-one", "foreign.txt")), true);
    assert.equal(existsSync(join(appDir, "ds-one", "page.tsx")), false);
    assert.deepEqual(report.kept, [join(appDir, "ds-one")]);
    assert.equal(existsSync(join(appDir, "ds-two")), false);
  });
});

describe("withTempRoutes lifecycle", () => {
  it("success: routes gone, exit code untouched", async () => {
    const temp = createTempRoutes(appDir, routes);
    await withTempRoutes(temp, { launch: okLaunch, run: async () => { assert.equal(listing().length, 2); }, report: quiet });
    assert.deepEqual(listing(), []);
    assert.equal(process.exitCode ?? 0, 0);
  });

  it("chromium launch failure: routes cleaned, original error kept", async () => {
    const temp = createTempRoutes(appDir, routes);
    await assert.rejects(withTempRoutes(temp, { launch: async () => { throw new Error("no chromium"); }, run: async () => {}, report: quiet }), /no chromium/);
    assert.deepEqual(listing(), []);
  });

  it("browser check failure: browser closed, routes cleaned", async () => {
    let closed = false;
    const temp = createTempRoutes(appDir, routes);
    await assert.rejects(withTempRoutes(temp, { launch: async () => ({ close: async () => { closed = true; } }), run: async () => { throw new Error("check failed"); }, report: quiet }), /check failed/);
    assert.equal(closed, true);
    assert.deepEqual(listing(), []);
  });

  it("browser close failure: cleanup still runs, failure reported", async () => {
    const lines = [];
    const temp = createTempRoutes(appDir, routes);
    await withTempRoutes(temp, { launch: async () => ({ close: async () => { throw new Error("close failed"); } }), run: async () => {}, report: (l) => lines.push(l) });
    assert.deepEqual(listing(), []);
    assert.match(lines.join("\n"), /close failed/);
    assert.equal(process.exitCode, 1);
  });

  it("existing directory: refuses before launching the browser", async () => {
    mkdirSync(join(appDir, "ds-two"));
    let launched = false;
    const temp = createTempRoutes(appDir, routes);
    await assert.rejects(withTempRoutes(temp, { launch: async () => { launched = true; return okLaunch(); }, run: async () => {}, report: quiet }), /already exist/);
    assert.equal(launched, false);
    assert.deepEqual(listing(), ["ds-two"]);
  });
});
