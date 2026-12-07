// Package C audit helper (read-only): WCAG contrast of the production semantic colour contract.
// Every value is read from apps/web/src/app/globals.css through lib/css-scopes.mjs (no copy of
// production values lives here). Exits 1 if a required pair misses its threshold or a colour cannot
// be parsed (no silent skips, no NaN). Informational rows (✗ info) never fail the run.
// Usage: node tools/agent-helpers/design-system/contrast-report.mjs
import { blend, contrast, hex, mixOklab, readScopes } from "./lib/css-scopes.mjs";

const { resolve, resolveOptional } = readScopes();
const failures = [];
const out = [];
const check = (label, ratio, min, required = true) => {
  const ok = ratio >= min;
  if (!ok && required) failures.push(`${label}: ${ratio.toFixed(2)} < ${min}`);
  return `${ratio.toFixed(2)}${ok ? "" : required ? " ✗" : " ✗ (info)"}`;
};
const row = (...cells) => out.push("| " + cells.join(" | ") + " |");
const sep = (n) => row(...Array(n).fill("---"));
const TEXT = 4.5, NONTEXT = 3;

for (const scope of ["legacy", "v1", "kanagawa"]) {
  const g = (n) => resolve(scope, `--${n}`);
  const field = resolveOptional(scope, "--dss-field");
  const surfaces = { canvas: g("background"), card: g("card"), field: !field || field === "transparent" ? g("background") : resolve(scope, "--dss-field"), overlay: g("popover"), muted: g("muted") };
  out.push(`\n### ${scope}\n`, `Surfaces: ${Object.entries(surfaces).map(([k, v]) => `${k} ${v}`).join(", ")}\n`);

  // 1. Soft-status text: every surface and 5/10/15/20 % tints of its own status colour over card and overlay.
  row("Soft token", "value", ...Object.keys(surfaces), "tint 5", "tint 10", "tint 15", "tint 20", "tint 30"); sep(6 + Object.keys(surfaces).length);
  for (const [soft, base] of [["destructive", "destructive"], ["success", "success"], ["warning", "warning"], ["info", "brand-cyan"]]) {
    const v = g(`${soft}-soft`);
    const tints = [0.05, 0.1, 0.15, 0.2, 0.3].map((a) => {
      const worst = Math.min(...Object.keys(surfaces).map((s) => contrast(v, blend(g(base), surfaces[s], a))));
      // /30 only exists in the unreachable `dark:` hover of the tinted destructive Button (no .dark ancestor is ever rendered): informational.
      return check(`${scope} ${soft}-soft on ${base}/${a * 100}`, worst, TEXT, a < 0.3);
    });
    row(`${soft}-soft`, v, ...Object.entries(surfaces).map(([k, s]) => check(`${scope} ${soft}-soft on ${k}`, contrast(v, s), TEXT)), ...tints);
  }

  // 2. Text on solid fills. Hover/active LIGHTEN with color-mix toward --foreground (dark text) or darken with
  //    alpha over the surface (light text). The direction that does not suit the polarity is informational.
  out.push("");
  const isDark = (c) => contrast(c, "#000000") < contrast(c, "#ffffff");
  row("Text on fill", "rest", "hover lighten 10%", "active lighten 16%", "hover /90 over card"); sep(5);
  const pair = (label, fg, fill, required = true) => {
    const dark = isDark(fg), light = (p) => contrast(fg, mixOklab(fill, g("foreground"), p));
    row(label, check(`${scope} ${label} rest`, contrast(fg, fill), TEXT, required), check(`${scope} ${label} hover`, light(10), TEXT, required && dark), check(`${scope} ${label} active`, light(16), TEXT, required && dark), check(`${scope} ${label} hover/90`, contrast(fg, blend(fill, surfaces.card, 0.9)), TEXT, required && !dark));
  };
  pair(`destructive-foreground ${g("destructive-foreground")} on destructive`, g("destructive-foreground"), g("destructive"));
  pair(`primary-foreground ${g("primary-foreground")} on primary ${g("primary")}`, g("primary-foreground"), g("primary"));
  pair("white on destructive (previous hand-made)", "#ffffff", g("destructive"), false);

  // 3. Text-role colours (4.5) and indicators (3) against every surface.
  out.push("");
  row("Role", "value", ...Object.keys(surfaces)); sep(2 + Object.keys(surfaces).length);
  for (const t of ["accent", "brand-cyan", "muted-foreground"]) row(`${t} as text`, g(t), ...Object.entries(surfaces).map(([k, s]) => check(`${scope} ${t} text on ${k}`, contrast(g(t), s), TEXT)));
  for (const t of ["ring", "accent"]) row(`${t} as border/focus`, g(t), ...Object.entries(surfaces).map(([k, s]) => check(`${scope} ${t} indicator on ${k}`, contrast(g(t), s), NONTEXT)));
  row("primary as border (info)", g("primary"), ...Object.entries(surfaces).map(([k, s]) => check(`${scope} primary border on ${k}`, contrast(g("primary"), s), NONTEXT, false)));
}

// 4. Input-border study (informational): the field boundary is identified by border and fill together.
out.push("\n### Field boundaries (informational; WCAG 1.4.11 asks 3:1 for the visual information needed to identify a control)\n");
row("Scope", "surface", "field fill", "--input border", "border on surface", "fill on surface", "border on fill"); sep(7);
for (const scope of ["legacy", "v1", "kanagawa"]) {
  const g = (n) => resolve(scope, `--${n}`);
  const f = resolveOptional(scope, "--dss-field");
  for (const surface of ["background", "card", "muted", "popover"]) {
    const s = g(surface);
    const fillRaw = !f || f === "transparent" ? s : resolve(scope, "--dss-field");
    const border = blend(g("input"), fillRaw);
    row(scope, surface, hex(blend(fillRaw, s)), g("input"), contrast(blend(g("input"), s), s).toFixed(2), contrast(fillRaw, s).toFixed(2), contrast(border, fillRaw).toFixed(2));
  }
}
console.log(out.join("\n"));
if (failures.length) { console.error("\nFAILURES:\n" + failures.map((f) => " - " + f).join("\n")); process.exit(1); }
console.log("\nAll required pairs pass.");
