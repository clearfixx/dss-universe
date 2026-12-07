// Package C helper: WCAG contrast of proposed soft-status tokens on canvas/card/field/overlay per scope.
// Surface values are read from globals.css via palette-report's parser logic (duplicated minimally here).
import { readFileSync } from "node:fs";
const css = readFileSync("apps/web/src/app/globals.css", "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const decl = (test) => { const o = {}; for (const m of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{([^{}]*)\}/g)) if (m[2].split(",").some((s) => test(s.trim()))) for (const d of m[3].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) o[d[1]] = d[2].trim(); return o; };
const S = { legacy: decl((s) => s === ":root"), v1: decl((s) => s === '[data-dss-design="v1"]'), kanagawa: decl((s) => s === '[data-dss-design="kanagawa"]') };
const get = (sc, n, d = 0) => { let v = S[sc][n] ?? (sc !== "legacy" ? S.v1[n] : undefined) ?? S.legacy[n]; const r = v?.match(/^var\((--[\w-]+)\)$/); return r && d < 5 ? get(sc, r[1], d + 1) : v; };
const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const lum = (c) => { const [r, g, b] = c.map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const cr = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const proposal = JSON.parse(process.argv[2] ?? "{}");
for (const sc of ["legacy", "v1", "kanagawa"]) {
  const bg = { canvas: get(sc, "--background"), card: get(sc, "--card"), field: get(sc, "--dss-field") && !get(sc, "--dss-field").startsWith("transparent") ? get(sc, "--dss-field") : get(sc, "--background"), overlay: get(sc, "--popover"), muted: get(sc, "--muted") };
  const fg = { ...proposal[sc], base_destructive: get(sc, "--destructive"), base_success: get(sc, "--success"), base_warning: get(sc, "--warning"), base_cyan: get(sc, "--brand-cyan"), muted_fg: get(sc, "--muted-foreground"), foreground: get(sc, "--foreground"), primary: get(sc, "--primary"), accent: get(sc, "--accent") };
  console.log(`\n${sc}  surfaces ${JSON.stringify(bg)}`);
  for (const [n, c] of Object.entries(fg)) console.log(n.padEnd(18), c, Object.entries(bg).map(([k, b]) => `${k} ${cr(c, b).toFixed(2)}`).join("  "));
}
