// DS-C-01 residual browser checks: real pointer :active/hover, forced-colors emulation, 4x AvatarGroup.
//
// Reproduce (repo root; dev server running, e.g. `cd apps/web && PORT=3100 pnpm dev`; rebuild @dss/design-system first):
//   node tools/agent-helpers/design-system/c01-residual-checks.mjs [baseUrl=http://localhost:3100] [outDir=.]
// The script copies the harness pages from ./color-harness into two TEMPORARY, unprotected dev routes
// (apps/web/src/app/ds-color-harness and ds-avatar-harness), runs the checks against them and ALWAYS removes them
// again, also on failure. If either route directory already exists it stops without touching anything. Foreign
// files that appear in those directories are never deleted (see temp-routes.mjs). It refuses non-local base URLs.
// Never commit or deploy those routes.
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { createTempRoutes, withTempRoutes } from "./temp-routes.mjs";

const base = process.argv[2] ?? "http://localhost:3100";
const outDir = process.argv[3] ?? ".";
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error("Refusing to run against a non-local base URL.");

const here = (path) => fileURLToPath(new URL(path, import.meta.url));
const appDir = here("../../../apps/web/src/app/");
const routes = [
  ["ds-color-harness", here("./color-harness/page.tsx")],
  ["ds-avatar-harness", here("./color-harness/avatar-page.tsx")],
];
const require = createRequire(new URL("../../../apps/web/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
mkdirSync(outDir, { recursive: true });
const temp = createTempRoutes(appDir, routes);
// The dev server notices new route files asynchronously: wait until both answer 200 (first hit also compiles them).
async function waitForRoutes() {
  const deadline = Date.now() + 120_000;
  for (const [name] of routes) {
    while ((await fetch(`${base}/${name}`).then((r) => r.status, () => 0)) !== 200) {
      if (Date.now() > deadline) throw new Error(`Route /${name} did not become available; is the dev server running at ${base}?`);
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  }
}

await withTempRoutes(temp, { launch: () => chromium.launch(), run: async (browser) => {
  await waitForRoutes();
  const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
  // The first request compiles the temporary route on the dev server.
  await page.goto(`${base}/ds-color-harness`, { waitUntil: "networkidle", timeout: 120_000 });
  const style = (id) => page.$eval(`#${id}`, (el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, color: c.color }; });
  const settle = () => page.waitForTimeout(350); // lets the 150ms colour transition finish before sampling
  const rows = {};
  for (const scope of ["legacy", "v1", "kanagawa"]) {
    for (const kind of ["solid", "tinted"]) {
      const id = `${scope}-${kind}`;
      await page.mouse.move(0, 0); await settle();
      const rest = await style(id);
      await page.locator(`#${id}`).hover(); await settle();
      const hover = await style(id);
      await page.mouse.down(); await settle();
      const active = await style(id);
      await page.mouse.up(); await page.mouse.move(0, 0);
      rows[id] = { rest, hover, active };
    }
  }
  console.log(JSON.stringify(rows, null, 1));

  await page.emulateMedia({ forcedColors: "active" });
  await page.reload({ waitUntil: "networkidle" });
  const forced = {};
  for (const id of ["legacy-default", "legacy-tinted", "legacy-solid", "legacy-solid-disabled", "v1-solid", "kanagawa-solid"]) forced[id] = await style(id);
  console.log("FORCED (Chromium emulation, not Windows High Contrast)", JSON.stringify(forced, null, 1));

  const zoom = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 4 });
  await zoom.goto(`${base}/ds-avatar-harness`, { waitUntil: "networkidle", timeout: 120_000 });
  for (const id of ["legacy-card-default", "kanagawa-muted-default", "v1-canvas-sm", "legacy-card-photos"]) {
    await zoom.locator(`#${id}`).screenshot({ path: `${outDir}/avatar-${id}.png` });
  }
} });
