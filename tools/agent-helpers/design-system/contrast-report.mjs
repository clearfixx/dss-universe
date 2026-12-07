// Package C audit helper (read-only): WCAG contrast of the proposed semantic colour contract.
// Single source of proposed values: apps/web/src/components/design/color-proposal.json (the same
// data the UI Kit "Colour proposal" renders). Surface/base values come from globals.css through
// lib/css-scopes.mjs. Exits 1 if a proposed pair misses its threshold, a legacy copy in the JSON
// differs from globals.css, or any colour cannot be parsed (no silent skips, no NaN).
// Usage: node tools/agent-helpers/design-system/contrast-report.mjs
import { readFileSync } from "node:fs";

import { blend, contrast, hex, mixOklab, parseColor, readScopes } from "./lib/css-scopes.mjs";

const proposal = JSON.parse(readFileSync("apps/web/src/components/design/color-proposal.json", "utf8"));
const { resolve } = readScopes();
const failures = [];
const out = [];
const check = (label, ratio, min, required = true) => {
  const ok = ratio >= min;
  if (!ok && required) failures.push(`${label}: ${ratio.toFixed(2)} < ${min}`);
  return `${ratio.toFixed(2)}${ok ? "" : required ? " ✗" : " ✗ (info)"}`;
};
const row = (...cells) => out.push("| " + cells.join(" | ") + " |");

for (const scope of ["legacy", "v1", "kanagawa"]) {
  const g = (n) => resolve(scope, `--${n}`);
  const p = proposal.scopes[scope].proposed;
  // 1. The legacy copy in the JSON must equal the real CSS.
  for (const [k, v] of Object.entries(proposal.scopes[scope].vars)) {
    const css = resolve(scope, k);
    const same = v === css || hex(parseColor(v)) === hex(parseColor(css));
    if (!same) failures.push(`${scope} ${k}: JSON ${v} != CSS ${css}`);
  }
  let field;
  try { field = resolve(scope, "--dss-field"); } catch { field = g("background"); }
  if (field === "transparent") field = g("background");
  const surfaces = { canvas: g("background"), card: g("card"), field, overlay: g("popover"), muted: g("muted") };
  out.push(`\n### ${scope}\n`, `Surfaces: ${Object.entries(surfaces).map(([k, v]) => `${k} ${v}`).join(", ")}\n`);

  // 2. Soft-status text (≥ 4.5 on every surface and on a 15 % tint of its own status colour over card).
  row("Soft token", "value", ...Object.keys(surfaces), "on tint/15");
  row("---", "---", ...Object.keys(surfaces).map(() => "---"), "---");
  for (const [soft, base] of [["destructive", "destructive"], ["success", "success"], ["warning", "warning"], ["info", "brand-cyan"]]) {
    const v = p[`--${soft}-soft`];
    const cells = Object.entries(surfaces).map(([k, s]) => check(`${scope} ${soft}-soft on ${k}`, contrast(v, s), 4.5));
    cells.push(check(`${scope} ${soft}-soft on ${base}/15`, contrast(v, blend(g(base), surfaces.card, 0.15)), 4.5));
    row(`${soft}-soft`, v, ...cells);
  }
  // 3. Foreground on solid fills. Hover is measured the way the recipe would apply it: lighten
  //    (color-mix 10 % foreground) and, for comparison, the existing alpha hover over card.
  out.push("");
  out.push("Hover columns: ✗ in the direction that does not suit the text polarity is informational (dark text needs a lighter fill, light text a darker one).", "");
  row("Pair (text on fill)", "rest", "hover lighten 10%", "hover /90 over card", "hover /80 over card");
  row("---", "---", "---", "---", "---");
  // Hover must keep AA in the direction that suits the text: dark text needs a lighter fill, light text a darker one.
  const isDark = (c) => contrast(c, "#000000") < contrast(c, "#ffffff");
  const pair = (label, fgv, fill, required) => {
    const dark = isDark(fgv), mark = (needed) => needed && required;
    row(label, check(`${scope} ${label} rest`, contrast(fgv, fill), 4.5, required), check(`${scope} ${label} hover-lighten`, contrast(fgv, mixOklab(fill, g("foreground"), 10)), 4.5, mark(dark)), check(`${scope} ${label} hover/90`, contrast(fgv, blend(fill, surfaces.card, 0.9)), 4.5, mark(!dark)), check(`${scope} ${label} hover/80`, contrast(fgv, blend(fill, surfaces.card, 0.8)), 4.5, false));
  };
  pair(`destructive-foreground ${p["--destructive-foreground"]} on destructive`, p["--destructive-foreground"], g("destructive"), true);
  pair(`white on destructive (today)`, "#ffffff", g("destructive"), false);
  pair(`primary-foreground ${g("primary-foreground")} on primary (today)`, g("primary-foreground"), g("primary"), false);
  if (scope === "legacy") {
    const a = proposal.legacyPrimaryOptions.A["--primary-foreground"], b = proposal.legacyPrimaryOptions.B["--primary"];
    pair(`option A: ${a} on primary`, a, g("primary"), true);
    pair(`option B: ${g("primary-foreground")} on primary ${b}`, g("primary-foreground"), b, true);
  }
  // 4. Non-text indicators need 3:1 against adjacent surfaces (WCAG 1.4.11). Informational for `primary`.
  out.push("");
  row("Indicator", "value", ...Object.keys(surfaces));
  row("---", "---", ...Object.keys(surfaces).map(() => "---"));
  for (const t of ["ring", "accent", "primary", "brand-cyan"]) row(`${t} (border/ring)`, g(t), ...Object.entries(surfaces).map(([k, s]) => check(`${scope} ${t} on ${k}`, contrast(g(t), s), 3, t === "ring" || t === "accent")));
}

// 5. Indigo uses (Tailwind indigo values, composed over the card of each scope).
out.push("\n### Indigo uses (palette values; composited on card)\n");
const indigo = { 100: "#e0e7ff", 200: "#c6d2ff", 500: "#615fff", 600: "#4f39f6" };
row("Use", "legacy", "v1", "kanagawa"); row("---", "---", "---", "---");
for (const [label, fg, fill, a] of [["XP “content”: indigo-100 on indigo-500/25", indigo[100], indigo[500], 0.25], ["Level chip: indigo-200 on indigo-500/20", indigo[200], indigo[500], 0.2], ["Staff tag: white on indigo-600", "#ffffff", indigo[600], 1]])
  row(label, ...["legacy", "v1", "kanagawa"].map((s) => check(`indigo ${label} ${s}`, contrast(fg, blend(fill, resolve(s, "--card"), a)), 4.5, false)));

// 6. Informational: form-field border (non-text 3:1) in each scope.
out.push("\n### Field border (`--input`) against the field/card surface, informational\n");
for (const scope of ["legacy", "v1", "kanagawa"]) {
  const card = resolve(scope, "--card");
  out.push(`- ${scope}: ${resolve(scope, "--input")} on card ${contrast(blend(resolve(scope, "--input"), card), card).toFixed(2)}`);
}
console.log(out.join("\n"));
if (failures.length) { console.error("\nFAILURES:\n" + failures.map((f) => " - " + f).join("\n")); process.exit(1); }
console.log("\nAll required pairs pass.");
