/*
 * LOC-04 Revision 02 screenshot helper (ad hoc, local only).
 *
 * Captures the Localization Center prototype on a running local web dev server.
 * Signs in with the seeded local development account. The password is read from
 * the environment, never stored here:
 *   LOC04_SHOT_PASSWORD  required, the seeded local development password
 * Optional:
 *   LOC04_SHOT_BASE      default http://localhost:3000
 *   LOC04_SHOT_EMAIL     default admin@dss.local
 *   LOC04_SHOT_OUT       default docs/design/prototypes/localization-center/revision-02
 *
 * Run from the repository root:
 *   node tools/agent-helpers/loc-04-shots/capture.cjs
 */
const path = require("node:path");
const fs = require("node:fs");
const { createRequire } = require("node:module");

const repo = path.resolve(__dirname, "..", "..", "..");
const requireFromWeb = createRequire(path.join(repo, "apps", "web", "package.json"));
const { chromium } = requireFromWeb("@playwright/test");

const BASE = process.env.LOC04_SHOT_BASE ?? "http://localhost:3000";
const EMAIL = process.env.LOC04_SHOT_EMAIL ?? "admin@dss.local";
const PASSWORD = process.env.LOC04_SHOT_PASSWORD;
const OUT = path.resolve(repo, process.env.LOC04_SHOT_OUT ?? "docs/design/prototypes/localization-center/revision-03");
const PREVIEW = `${BASE}/command-deck/design/prototypes/localization-center/preview?scope=kanagawa`;

if (!PASSWORD) {
  console.error("LOC04_SHOT_PASSWORD is required (seeded local development password).");
  process.exit(2);
}

const DESKTOP = { width: 1440, height: 900 };
const MOBILE = { width: 390, height: 844 };
const CONTROL = { width: 1536, height: 1024 };
const LAPTOP = { width: 1280, height: 800 };
const TABLET = { width: 1024, height: 768 };

// [file, viewport, url, optional tab name to click after load]
const SHOTS = [
  ["control-1536x1024-overview.png", CONTROL, `${PREVIEW}&scenario=overview`],
  ["control-1536x1024-shell.png", CONTROL, `${BASE}/command-deck/design/prototypes/localization-center`],
  ["laptop-1280-overview.png", LAPTOP, `${PREVIEW}&scenario=overview`],
  ["tablet-1024-overview.png", TABLET, `${PREVIEW}&scenario=overview`],
  ["desktop-overview.png", DESKTOP, `${PREVIEW}&scenario=overview`],
  ["desktop-languages.png", DESKTOP, `${PREVIEW}&scenario=languages`],
  ["desktop-translations-workspace.png", DESKTOP, `${PREVIEW}&scenario=translations-workspace`],
  ["desktop-translation-editor.png", DESKTOP, `${PREVIEW}&scenario=translation-edit`],
  ["desktop-key-registry.png", DESKTOP, `${PREVIEW}&scenario=overview`, "Реєстр ключів"],
  ["desktop-change-history.png", DESKTOP, `${PREVIEW}&scenario=change-history`],
  ["mobile-overview.png", MOBILE, `${PREVIEW}&scenario=overview`],
  ["mobile-translations-workspace.png", MOBILE, `${PREVIEW}&scenario=translations-workspace`],
  ["shell-command-deck-overview.png", DESKTOP, `${BASE}/command-deck/design/prototypes/localization-center`],
];

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({ viewport: DESKTOP });
  const page = await context.newPage();

  await page.goto(`${BASE}/login`);
  await page.locator('input[name="email"]').fill(EMAIL);
  await page.locator('input[name="password"]').fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/login"), { timeout: 60_000 });

  for (const [file, viewport, url, tab] of SHOTS) {
    await page.setViewportSize(viewport);
    await page.goto(url);
    // The preview renders the prototype heading; the Studio shell route shows the catalog title from metadata.
    const heading = url.includes("/preview") ? "Локалізація" : "Центр локалізації";
    await page.getByRole("heading", { level: 1, name: heading }).first().waitFor({ timeout: 90_000 });
    if (tab) await page.getByRole("tab", { name: tab }).click();
    // The Command Deck shell opens on the Legacy scope; the shell capture must show the Kanagawa contract.
    if (url.endsWith("/localization-center") && !url.includes("/preview")) {
      await page.getByLabel("Design scope").selectOption("kanagawa");
    }
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: path.join(OUT, file), fullPage: true });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    console.log(`saved ${file} · horizontal overflow ${overflow}px`);
  }
  await browser.close();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
