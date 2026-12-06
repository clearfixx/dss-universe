// Package C audit helper: lists Tailwind palette classes still used in apps/web/src
// (non-test files), how often, in which areas, and the nearest semantic token of the
// legacy palette. Read-only. Usage: node tools/agent-helpers/design-system/palette-report.mjs
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const root = process.cwd();
const theme = readFileSync(join(root, "apps/web/node_modules/tailwindcss/theme.css"), "utf8");
const palette = {};
for (const m of theme.matchAll(/--color-([a-z]+-\d+): oklch\(([\d.]+)% ([\d.]+) ([\d.]+)\)/g)) palette[m[1]] = [+m[2] / 100, +m[3], +m[4]];

function oklchToRgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180), b = C * Math.sin((h * Math.PI) / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
  return lin.map((v) => Math.round(255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))));
}
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
// Legacy (unscoped) semantic tokens from globals.css :root.
const tokens = { foreground: "#f9fafb", "muted-foreground": "#94a3b8", primary: "#8b5cf6", accent: "#a78bfa", destructive: "#ef4444", "brand-cyan": "#06b6d4", success: "#22c55e", warning: "#f59e0b", background: "#0b0f1a", card: "#121726", muted: "#1a1b34", secondary: "#1c1d3a" };
const dist = (x, y) => Math.hypot(...x.map((v, i) => v - y[i]));

const re = /\b(bg|text|border|ring|divide|fill|stroke|decoration)-([a-z]+-\d{2,3})(\/\d+)?/g;
const skip = new Set(["node_modules", ".next", "dist", "coverage"]);
const hits = {};
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    if (skip.has(name)) continue;
    const p = join(dir, name), st = statSync(p);
    if (st.isDirectory()) { walk(p); continue; }
    if (!/\.(tsx|ts|css)$/.test(name) || /\.(spec|test)\.|\.d\.ts$|globals\.css$/.test(name)) continue;
    const area = relative(join(root, "apps/web/src"), p).split(/[\/]/).slice(0, 2).join("/");
    for (const m of readFileSync(p, "utf8").matchAll(re)) {
      if (!palette[m[2]]) continue;
      const key = `${m[1]}-${m[2]}`;
      (hits[key] ??= { n: 0, areas: {} }).n++;
      hits[key].areas[area] = (hits[key].areas[area] ?? 0) + 1;
    }
  }
})(join(root, "apps/web/src"));

const rows = Object.entries(hits).sort((a, b) => b[1].n - a[1].n).map(([key, v]) => {
  const shade = key.replace(/^[a-z]+-/, "");
  const rgb = oklchToRgb(palette[shade]);
  const best = Object.entries(tokens).map(([t, h]) => [t, dist(rgb, hex(h))]).sort((a, b) => a[1] - b[1])[0];
  return { cls: key, count: v.n, rgb: "#" + rgb.map((c) => c.toString(16).padStart(2, "0")).join(""), nearest: best[0], distance: Math.round(best[1]), areas: Object.entries(v.areas).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([a, c]) => `${a}:${c}`).join(" ") };
});
console.log(JSON.stringify(rows, null, 1));
