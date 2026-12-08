// DS-C-01 residual browser checks (real pointer :active, hover, forced-colors, zoomed AvatarGroup).
// Needs the temporary routes /ds-color-harness and /ds-avatar-harness (copy from ./color-harness) on a running dev server.
// Usage (repo root): node tools/agent-helpers/design-system/c01-residual-checks.mjs [baseUrl] [outDir]
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";

const require = createRequire(new URL("../../../apps/web/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const base = process.argv[2] ?? "http://localhost:3100";
const outDir = process.argv[3] ?? ".";
mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 1 });
await page.goto(`${base}/ds-color-harness`, { waitUntil: "networkidle" });
const style = (id) => page.$eval(`#${id}`, (el) => { const c = getComputedStyle(el); return { bg: c.backgroundColor, color: c.color, ring: c.boxShadow.split("), ").pop().slice(0, 80), outline: c.outlineStyle, tr: c.transform }; });
const settle = () => page.waitForTimeout(350);
const rows = {};
for (const scope of ["legacy", "v1", "kanagawa"]) {
  for (const kind of ["solid", "tinted"]) {
    const id = `${scope}-${kind}`;
    const el = page.locator(`#${id}`);
    await page.mouse.move(0, 0); await settle();
    const rest = await style(id);
    await el.hover(); await settle();
    const hover = await style(id);
    await page.mouse.down(); await settle();
    const active = await style(id);
    await page.mouse.up(); await page.mouse.move(0, 0); await settle();
    rows[id] = { rest, hover, active };
  }
}
console.log(JSON.stringify(rows, null, 1));

// Forced colors.
await page.emulateMedia({ forcedColors: "active" });
await page.reload({ waitUntil: "networkidle" });
const forced = {};
for (const id of ["legacy-default", "legacy-tinted", "legacy-solid", "legacy-solid-disabled", "v1-solid", "kanagawa-solid"]) forced[id] = await style(id);
console.log("FORCED", JSON.stringify(forced, null, 1));
await page.emulateMedia({ forcedColors: "none" });

// AvatarGroup at 4x.
const zoom = await browser.newPage({ viewport: { width: 1500, height: 1000 }, deviceScaleFactor: 4 });
await zoom.goto(`${base}/ds-avatar-harness`, { waitUntil: "networkidle" });
for (const id of ["legacy-card-default", "kanagawa-muted-default", "v1-canvas-sm", "legacy-card-photos"]) {
  await zoom.locator(`#${id}`).screenshot({ path: `${outDir}/avatar-${id}.png` });
}
await browser.close();
