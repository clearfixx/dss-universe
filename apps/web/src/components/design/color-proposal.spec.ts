// @vitest-environment node
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { countDebt } from "@/config/design-debt";

import proposal from "./color-proposal.json";

// Contract for the Package C colour proposal: the preview data must agree with globals.css, every
// proposed token must be a real colour, and the proposed pairs must keep their contrast. The maths
// is deliberately tiny and independent of the audit tools in tools/agent-helpers.
const css = readFileSync(fileURLToPath(new URL("../../app/globals.css", import.meta.url)), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const read = (test: (selector: string) => boolean) => {
  const out: Record<string, string> = {};
  for (const m of css.matchAll(/(^|\n)\s*([^{}\n][^{}]*)\{([^{}]*)\}/g)) {
    if (!m[2].split(",").some((s) => test(s.trim()))) continue;
    for (const d of m[3].matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) out[d[1]] = d[2].trim();
  }
  return out;
};
const blocks = {
  legacy: read((s) => s === ":root"),
  v1: read((s) => s === '[data-dss-design="v1"]'),
  kanagawa: read((s) => s === '[data-dss-design="kanagawa"]'),
};
type Scope = keyof typeof blocks;
const scopes = ["legacy", "v1", "kanagawa"] as const;

function token(scope: Scope, name: string, depth = 0): string {
  const raw = blocks[scope][name] ?? (scope !== "legacy" ? blocks.v1[name] : undefined) ?? blocks.legacy[name];
  if (raw === undefined) throw new Error(`${name} is not defined for ${scope}`);
  const ref = raw.match(/^var\((--[a-z0-9-]+)\)$/);
  if (ref && depth < 5) return token(scope, ref[1], depth + 1);
  return raw;
}
type Rgba = [number, number, number, number];
function parse(value: string): Rgba {
  const v = value.trim();
  const six = v.match(/^#([0-9a-f]{6})$/i);
  if (six) return [0, 2, 4].map((i) => parseInt(six[1].slice(i, i + 2), 16)).concat(1) as Rgba;
  const rgba = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)$/);
  if (rgba) return [+rgba[1], +rgba[2], +rgba[3], rgba[4] === undefined ? 1 : +rgba[4]];
  throw new Error(`Unrecognised colour: ${value}`);
}
const over = (fg: string, bg: string, alpha = 1): Rgba => {
  const f = parse(fg), b = parse(bg), a = f[3] * alpha;
  return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1];
};
const lum = ([r, g, b]: Rgba) => [r, g, b].map((c) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((s, v, i) => s + v * [0.2126, 0.7152, 0.0722][i], 0);
const ratio = (fg: Rgba, bg: Rgba) => { const [x, y] = [lum(fg), lum(bg)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

function surfaces(scope: Scope) {
  const canvas = token(scope, "--background");
  let field = canvas;
  try { const f = token(scope, "--dss-field"); if (f !== "transparent") field = f; } catch { /* legacy: transparent over canvas */ }
  return { canvas, card: token(scope, "--card"), field, overlay: token(scope, "--popover"), muted: token(scope, "--muted") };
}
const statusBase = { "--destructive-soft": "--destructive", "--success-soft": "--success", "--warning-soft": "--warning", "--info-soft": "--brand-cyan" } as const;

describe("colour proposal data", () => {
  it.each(scopes)("legacy/preview copy of %s variables matches globals.css", (scope) => {
    for (const [name, value] of Object.entries(proposal.scopes[scope].vars)) {
      expect(parse(value), `${scope} ${name}`).toEqual(parse(token(scope, name)));
    }
  });

  it.each(scopes)("%s: proposed tokens exist, parse and are not already defined in CSS", (scope) => {
    const proposed = proposal.scopes[scope].proposed as Record<string, string>;
    expect(Object.keys(proposed).sort()).toEqual(["--destructive-foreground", "--destructive-soft", "--info-soft", "--success-soft", "--warning-soft"]);
    for (const [name, value] of Object.entries(proposed)) {
      expect(() => parse(value), name).not.toThrow();
      expect(blocks[scope][name], `${name} must not already exist in ${scope}`).toBeUndefined();
    }
  });

  it.each(scopes)("%s: soft-status text keeps AA on every surface and on its own 15 %% tint", (scope) => {
    const proposed = proposal.scopes[scope].proposed as Record<string, string>;
    const s = surfaces(scope);
    for (const [soft, base] of Object.entries(statusBase)) {
      const fg = parse(proposed[soft]);
      for (const [name, bg] of Object.entries(s)) expect(ratio(fg, parse(bg)), `${scope} ${soft} on ${name}`).toBeGreaterThanOrEqual(4.5);
      expect(ratio(fg, over(token(scope, base), s.card, 0.15)), `${scope} ${soft} on tint`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(scopes)("%s: destructive-foreground is AA on the solid destructive fill", (scope) => {
    const proposed = proposal.scopes[scope].proposed as Record<string, string>;
    expect(ratio(parse(proposed["--destructive-foreground"]), parse(token(scope, "--destructive")))).toBeGreaterThanOrEqual(4.5);
  });

  it("legacy primary: option A and option B both reach AA, today's pair does not", () => {
    const fill = token("legacy", "--primary"), fg = token("legacy", "--primary-foreground");
    expect(ratio(parse(fg), parse(fill))).toBeLessThan(4.5);
    expect(ratio(parse(proposal.legacyPrimaryOptions.A["--primary-foreground"]), parse(fill))).toBeGreaterThanOrEqual(4.5);
    expect(ratio(parse(fg), parse(proposal.legacyPrimaryOptions.B["--primary"]))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(scopes)("%s: ring and accent keep 3:1 against adjacent surfaces (selected border / focus)", (scope) => {
    for (const name of ["--ring", "--accent"]) for (const [surface, bg] of Object.entries(surfaces(scope))) {
      expect(ratio(parse(token(scope, name)), parse(bg)), `${scope} ${name} on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("demo before/after samples do not add to production design debt", () => {
    const source = readFileSync(fileURLToPath(new URL("./color-proposal-samples.tsx", import.meta.url)), "utf8");
    expect(countDebt(source)).toBe(0);
  });
});
