// Package C audit helper (read-only). Inventory of Tailwind palette classes used in apps/web/src
// (non-test files), their module distribution, usage context, and hand-made patterns that
// duplicate existing design-system recipes. Legacy/v1/Kanagawa token values are read from
// apps/web/src/app/globals.css at run time (no hard-coded colours); the report prints the git
// SHA it was run on so numbers can be tied to a revision.
// Usage: node tools/agent-helpers/design-system/palette-report.mjs   (prints JSON)
// NOTE: this is NOT the design-debt-ratchet metric (different scan scope and patterns).
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const src = join(root, "apps/web/src");

// ---- palette of Tailwind v4 (oklch -> sRGB) -------------------------------------------------
const theme = readFileSync(join(root, "apps/web/node_modules/tailwindcss/theme.css"), "utf8");
const palette = {};
for (const m of theme.matchAll(/--color-([a-z]+-\d+): oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)/g)) palette[m[1]] = [+m[2] / 100, +m[3], +m[4]];
function oklchToRgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
}
const toHex = (rgb) => "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join("");

// ---- scope tokens read from globals.css -----------------------------------------------------
const css = readFileSync(join(src, "app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
function declarations(selectorTest) {
  const out = {};
  for (const m of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{([^{}]*)\}/g)) {
    const selectors = m[2].split(",").map((s) => s.trim());
    if (!selectors.some(selectorTest)) continue;
    for (const d of m[3].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  }
  return out;
}
const scopes = {
  legacy: declarations((s) => s === ":root"),
  v1: declarations((s) => s === '[data-dss-design="v1"]'),
  kanagawa: declarations((s) => s === '[data-dss-design="kanagawa"]'),
};
function resolve(scope, name, depth = 0) {
  const v = scopes[scope][name] ?? (scope !== "legacy" ? scopes.v1[name] : undefined) ?? scopes.legacy[name];
  if (!v || depth > 5) return v;
  const ref = v.match(/^var\((--[a-z0-9-]+)\)$/);
  return ref ? resolve(scope, ref[1], depth + 1) : v;
}
const semantic = ["background", "card", "popover", "muted", "secondary", "foreground", "muted-foreground", "primary", "accent", "destructive", "success", "warning", "brand-cyan"];
const tokenTable = Object.fromEntries(Object.keys(scopes).map((s) => [s, Object.fromEntries(semantic.map((t) => [t, resolve(s, `--${t}`)]))]));
const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const dist = (x, y) => Math.hypot(...x.map((v, i) => v - y[i]));
const legacyHex = Object.fromEntries(Object.entries(tokenTable.legacy).filter(([, v]) => /^#[0-9a-f]{6}$/i.test(v ?? "")));

// ---- scan ------------------------------------------------------------------------------------
const skip = new Set(["node_modules", ".next", "dist", "coverage"]);
const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (!/\.(tsx|ts)$/.test(name) || /\.(spec|test)\.|\.d\.ts$/.test(name)) continue;
    files.push(p);
  }
})(src);
const moduleOf = (p) => {
  const parts = relative(src, p).replace(/\\/g, "/").split("/");
  return ["features", "app", "components"].includes(parts[0]) ? parts.slice(0, 2).join("/") : parts[0];
};

const classRe = /(?<![\w-])((?:[a-z0-9-]+:)*)(bg|text|border|ring|divide|fill|stroke|decoration|from|to|via|outline|shadow)-([a-z]+-\d{2,3})(\/\d+)?(?![\w-])/g;
const stringRe = /(["'`])((?:(?!\1)[^\n\\])*?)\1/g;

const classes = {}, contexts = {};
const handMade = { card: {}, chip: {}, field: {}, button: {}, statusSurface: {} };
const bump = (o, k, by = 1) => { o[k] = (o[k] ?? 0) + by; };
let uses = 0;

function roleOf(prefix, variants, full) {
  const state = variants.match(/(hover|focus-visible|focus|active|disabled|aria-[a-z-]+|data-\[[^\]]+\]|group-hover|peer-[a-z]+)/)?.[1];
  const chip = /\brounded-(full|md|sm)\b/.test(full) && /\btext-(xs|\[1\d+px\])\b/.test(full) && /\bpx-\d/.test(full);
  const surface = /\brounded(-[a-z0-9]+)?\b/.test(full) && /\bborder\b/.test(full);
  const field = /\b(h-8|h-9|h-10|h-11)\b/.test(full) && /\bborder\b/.test(full) && /\bpx-\d/.test(full) && !/\binline-flex\b/.test(full);
  let role;
  if (prefix === "text") role = chip ? "chip-text" : "text";
  else if (prefix === "bg") role = chip ? "chip-surface" : surface ? "surface" : "fill";
  else if (prefix === "border" || prefix === "divide" || prefix === "outline") role = chip ? "chip-border" : field ? "field-border" : "border";
  else if (prefix === "ring") role = "ring/focus";
  else role = prefix;
  return state ? `${role}:${state.replace(/\[.*\]/, "[…]")}` : role;
}

for (const p of files) {
  const text = readFileSync(p, "utf8");
  const mod = moduleOf(p);
  for (const s of text.matchAll(stringRe)) {
    const full = s[2];
    if (!/\s/.test(full) && !/(bg|text|border|ring)-/.test(full)) continue;
    if (/\brounded(-[a-z0-9]+)?\b/.test(full) && /\bborder\b/.test(full) && /\bbg-/.test(full) && /\bp[xy]?-\d/.test(full) && !/\b(inline-flex|h-\d)/.test(full)) bump(handMade.card, mod);
    if (/\brounded-(full|md|sm)\b/.test(full) && /\btext-(xs|\[1\d+px\])\b/.test(full) && /\bpx-\d/.test(full) && /\b(inline-flex|inline-block|border|bg-)/.test(full)) bump(handMade.chip, mod);
    if (/\b(h-8|h-9|h-10|h-11)\b/.test(full) && /\bborder\b/.test(full) && /\bpx-\d/.test(full) && /\b(rounded|bg-)/.test(full) && !/\binline-flex\b/.test(full)) bump(handMade.field, mod);
    if (/\binline-flex\b/.test(full) && /\bitems-center\b/.test(full) && /\b(h-\d+|px-\d)/.test(full) && /\brounded/.test(full) && /\bfont-(medium|semibold)\b/.test(full) && /\b(hover:|bg-)/.test(full)) bump(handMade.button, mod);
    if (/\bborder-(rose|red|amber|emerald|green|cyan|sky|blue|orange)-\d+/.test(full) && /\bbg-(rose|red|amber|emerald|green|cyan|sky|blue|orange)-\d+/.test(full)) bump(handMade.statusSurface, mod);
    for (const m of full.matchAll(classRe)) {
      if (!palette[m[3]]) continue;
      const key = `${m[2]}-${m[3]}`;
      const c = (classes[key] ??= { n: 0, modules: {} });
      c.n++; uses++;
      bump(c.modules, mod);
      bump((contexts[key] ??= {}), roleOf(m[2], m[1], full));
    }
  }
}

let sha = "unknown";
try { sha = execSync("git rev-parse HEAD", { cwd: root }).toString().trim(); } catch { /* not a checkout */ }

const rows = Object.entries(classes).sort((a, b) => b[1].n - a[1].n).map(([key, v]) => {
  const shade = key.replace(/^[a-z]+-/, "");
  const rgb = oklchToRgb(palette[shade]);
  const best = Object.entries(legacyHex).map(([t, h]) => [t, dist(rgb, hexToRgb(h))]).sort((a, b) => a[1] - b[1])[0];
  return {
    cls: key, count: v.n, rgb: toHex(rgb), nearestLegacyToken: best[0], distance: Math.round(best[1]),
    modules: Object.entries(v.modules).sort((a, b) => b[1] - a[1]).map(([m, c]) => `${m}:${c}`),
    contexts: Object.entries(contexts[key]).sort((a, b) => b[1] - a[1]).map(([r, c]) => `${r}:${c}`),
  };
});
const byModule = {}, byFamily = {};
for (const r of rows) {
  for (const e of r.modules) { const i = e.lastIndexOf(":"); bump(byModule, e.slice(0, i), +e.slice(i + 1)); }
  bump(byFamily, r.cls.replace(/^[a-z]+-/, "").split("-")[0], r.count);
}

console.log(JSON.stringify({
  revision: sha,
  scanScope: "apps/web/src, *.ts/*.tsx, excluding spec/test/d.ts; class strings only (not the ratchet scan)",
  tokenSource: "apps/web/src/app/globals.css (read at run time)",
  tokens: tokenTable,
  totals: { uniqueClasses: rows.length, uses },
  byFamily, byModule: Object.fromEntries(Object.entries(byModule).sort((a, b) => b[1] - a[1])),
  handMadeHeuristic: handMade,
  rows,
}, null, 1));
