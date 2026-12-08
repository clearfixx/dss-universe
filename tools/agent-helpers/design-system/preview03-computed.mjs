// Prints computed colours/typography of the owner's HTML Preview 03 for comparison with the Studio prototype.
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
const require = createRequire(new URL("../../../apps/web/package.json", import.meta.url));
const { chromium } = require("@playwright/test");
const file = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
await page.goto(pathToFileURL(file).href);
const out = await page.evaluate(() => {
  const c = (selector, props) => { const e = document.querySelector(selector); if (!e) return null; const s = getComputedStyle(e); return props.map((p) => s.getPropertyValue(p)).join(" | "); };
  return {
    interLocal: document.fonts.check("14px Inter"),
    body: c("body", ["background-color", "color", "font-family", "font-size", "line-height"]),
    header: c("header", ["background-color"]),
    sidebar: c("aside.sidebar", ["background-color"]),
    card: c(".card", ["background-color", "border-top-color", "border-top-width"]),
    item: c(".item-title", ["color", "font-size", "font-weight"]),
    muted: c(".item small", ["color", "font-size"]),
    ico: c(".ico", ["stroke-width", "width"]),
    h1: c("h1", ["font-size", "font-weight", "font-family"]),
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
