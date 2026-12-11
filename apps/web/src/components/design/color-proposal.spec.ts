// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { semanticTokens } from "@dss/design-system";
import { describe, expect, it } from "vitest";

import { countDebt } from "@/config/design-debt";

import preview from "./color-proposal.json";

/** Soft-status tokens are for text and icons only: report fill/border/ring-like utilities that use one. */
const SOFT_MISUSE = /(?:^|[\s"'`:])(?:bg|border(?:-[trblxy])?|ring|outline|divide|from|via|to)-(?:\(--[\w-]+-soft\)|\[var\(--[\w-]+-soft\)\]|[a-z]+-soft)(?![\w-])/g;
const findSoftMisuse = (text: string) => text.match(SOFT_MISUSE) ?? [];

// Contract for the production colour tokens introduced by C-01 (soft-status text, destructive
// foreground, legacy primary). Values are read from globals.css — the only source — and checked for
// presence in every scope and for WCAG contrast. The maths is deliberately tiny and independent of
// tools/agent-helpers (the audit CLI repeats the checks with the same rules).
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
  if (ref) {
    if (depth >= 5) throw new Error(`${name} in ${scope}: var() chain too deep`);
    return token(scope, ref[1], depth + 1);
  }
  return raw;
}
type Rgba = [number, number, number, number];
const bounded = (n: number, max: number, v: string) => { if (!Number.isFinite(n) || n < 0 || n > max) throw new Error(`Invalid number in ${v}`); return n; };
function parse(value: string): Rgba {
  const v = value.trim();
  const six = v.match(/^#([0-9a-f]{6})$/i);
  if (six) return [...[0, 2, 4].map((i) => parseInt(six[1].slice(i, i + 2), 16)), 1] as Rgba;
  const rgba = v.match(/^rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)(?:[ ,/]+([\d.]+))?\s*\)$/);
  if (rgba) return [bounded(+rgba[1], 255, v), bounded(+rgba[2], 255, v), bounded(+rgba[3], 255, v), rgba[4] === undefined ? 1 : bounded(+rgba[4], 1, v)];
  // hsl(240deg 12.68% 13.92%) — how the approved Violet Elevation surfaces are declared.
  const hsl = v.match(/^hsl\(\s*([\d.]+)deg\s+([\d.]+)%\s+([\d.]+)%\s*\)$/);
  if (hsl) {
    const h = bounded(+hsl[1], 360, v), sat = bounded(+hsl[2], 100, v) / 100, light = bounded(+hsl[3], 100, v) / 100;
    const c = (1 - Math.abs(2 * light - 1)) * sat, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = light - c / 2;
    const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
    return [(r + m) * 255, (g + m) * 255, (b + m) * 255, 1];
  }
  throw new Error(`Unrecognised colour: ${value}`);
}
const over = (fg: string | Rgba, bg: string | Rgba, alpha = 1): Rgba => {
  const f = typeof fg === "string" ? parse(fg) : fg, b = typeof bg === "string" ? parse(bg) : bg, a = f[3] * alpha;
  return [f[0] * a + b[0] * (1 - a), f[1] * a + b[1] * (1 - a), f[2] * a + b[2] * (1 - a), 1];
};
const lin = (c: number) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const lum = ([r, g, b]: Rgba) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
const ratio = (fg: Rgba, bg: Rgba) => { const [x, y] = [lum(fg), lum(bg)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const P = (v: string) => parse(v);

// color-mix(in oklab, base, other pct%) — what the solid destructive hover/active classes compute.
function mixOklab(base: Rgba, other: Rgba, pct: number): Rgba {
  const toLab = ([r, g, b]: Rgba) => {
    const [R, G, B] = [lin(r), lin(g), lin(b)];
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B), m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B), s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const [x, y] = [toLab(base), toLab(other)], t = pct / 100, [L, a, b] = x.map((v, i) => v * (1 - t) + y[i] * t);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const enc = (v: number) => 255 * Math.min(1, Math.max(0, v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
  return [enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), 1];
}

function surfaces(scope: Scope) {
  const canvas = token(scope, "--background");
  const field = blocks[scope]["--dss-field"] ?? (scope !== "legacy" ? blocks.v1["--dss-field"] : undefined);
  return { canvas, card: token(scope, "--card"), field: field && field !== "transparent" ? token(scope, "--dss-field") : canvas, overlay: token(scope, "--popover"), muted: token(scope, "--muted") };
}
const soft = { "--destructive-soft": "--destructive", "--success-soft": "--success", "--warning-soft": "--warning", "--info-soft": "--brand-cyan" } as const;
const newTokens = [...Object.keys(soft), "--destructive-foreground"];

describe("semantic colour contract (C-01)", () => {
  it("exposes the new tokens by name in the shared contract", () => {
    const names = Object.values(semanticTokens.color);
    for (const name of newTokens) expect(names, name).toContain(name);
  });

  it.each(scopes)("%s: every new token resolves to a valid colour", (scope) => {
    for (const name of newTokens) expect(() => parse(token(scope, name)), `${scope} ${name}`).not.toThrow();
  });

  it("keeps the approved values", () => {
    expect(token("legacy", "--destructive-foreground")).toBe("#0b0f1a");
    expect(token("v1", "--destructive-foreground")).toBe("#0b0f14");
    expect(token("kanagawa", "--destructive-foreground")).toBe("#121219");
    expect(token("legacy", "--primary")).toBe("#8457ea");
    expect(token("legacy", "--primary-foreground")).toBe("#ffffff");
    expect(token("legacy", "--ring")).toBe("#8b5cf6");
    expect(token("legacy", "--destructive")).toBe("#ef4444");
    expect(token("v1", "--primary")).toBe("#6d28d9");
    expect(token("kanagawa", "--primary")).toBe("#957fb8");
    expect(token("legacy", "--destructive-soft")).toBe("#ffa1ad");
    expect(token("v1", "--info-soft")).toBe("#7dd3fc");
    expect(token("kanagawa", "--success-soft")).toBe("#b3d08c");
  });

  it.each(scopes)("%s: soft-status text keeps AA on every surface and on its own 5/10/15/20 %% tints", (scope) => {
    const s = surfaces(scope);
    for (const [name, base] of Object.entries(soft)) {
      const fg = P(token(scope, name));
      for (const [surface, bg] of Object.entries(s)) expect(ratio(fg, P(bg)), `${scope} ${name} on ${surface}`).toBeGreaterThanOrEqual(4.5);
      for (const tint of [0.05, 0.1, 0.15, 0.2]) for (const base_ of [s.card, s.overlay]) {
        expect(ratio(fg, over(token(scope, base), base_, tint)), `${scope} ${name} on ${base}/${tint * 100}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it.each(scopes)("%s: tinted destructive Button text (soft) is AA on every surface at rest /10 and hover /20", (scope) => {
    const fg = P(token(scope, "--destructive-soft")), fill = token(scope, "--destructive");
    for (const [surface, bg] of Object.entries(surfaces(scope))) for (const tint of [0.1, 0.2]) {
      expect(ratio(fg, over(fill, P(bg), tint)), `${scope} destructive-soft on destructive/${tint * 100} over ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("the soft-token misuse detector flags fills/borders/rings and allows text and icons", () => {
    const bad = [
      "bg-info-soft", "bg-(--info-soft)", "bg-(--info-soft)/5", "bg-[var(--info-soft)]", "border-destructive-soft/40",
      "border-(--info-soft)/40", "border-t-warning-soft", "ring-success-soft", "hover:bg-destructive-soft/10", "x from-info-soft",
    ];
    const good = [
      "text-info-soft", "text-(--info-soft)", "hover:text-destructive-soft", "bg-brand-cyan/5", "border-brand-cyan/30",
      "[&_svg]:text-warning-soft", "bg-destructive/10 text-destructive-soft",
    ];
    for (const example of bad) expect(findSoftMisuse(example), example).not.toEqual([]);
    for (const example of good) expect(findSoftMisuse(example), example).toEqual([]);
  });

  it("soft tokens never appear in fills or borders of the demo cases or any shared recipe", () => {
    expect(findSoftMisuse(JSON.stringify(preview.cases))).toEqual([]);
    const dir = fileURLToPath(new URL("../../../../../packages/design-system/src/recipes/", import.meta.url));
    const files = readdirSync(dir).filter((name) => name.endsWith(".ts") && !name.endsWith(".spec.ts"));
    expect(files.length).toBeGreaterThan(5);
    for (const name of files) expect(findSoftMisuse(readFileSync(dir + name, "utf8")), name).toEqual([]);
  });

  it.each(scopes)("%s: destructive-foreground is AA on the solid fill at rest, hover and active (lightened)", (scope) => {
    const fg = P(token(scope, "--destructive-foreground")), fill = P(token(scope, "--destructive")), light = P(token(scope, "--foreground"));
    expect(ratio(fg, fill)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(fg, mixOklab(fill, light, 10)), `${scope} hover`).toBeGreaterThanOrEqual(4.5);
    expect(ratio(fg, mixOklab(fill, light, 16)), `${scope} active`).toBeGreaterThanOrEqual(4.5);
  });

  it.each(scopes)("%s: primary foreground is AA on primary, also on the darkened hover where the text is light", (scope) => {
    const fg = P(token(scope, "--primary-foreground")), fill = P(token(scope, "--primary"));
    expect(ratio(fg, fill)).toBeGreaterThanOrEqual(4.5);
    const dark = lum(fg) < lum(fill);
    if (!dark) expect(ratio(fg, over(fill, token(scope, "--card"), 0.9))).toBeGreaterThanOrEqual(4.5);
  });

  it.each(scopes)("%s: text colours reach 4.5 and indicators 3 on every surface", (scope) => {
    for (const [surface, bg] of Object.entries(surfaces(scope))) {
      for (const name of ["--accent", "--brand-cyan", "--muted-foreground"]) expect(ratio(P(token(scope, name)), P(bg)), `${scope} ${name} text on ${surface}`).toBeGreaterThanOrEqual(4.5);
      for (const name of ["--ring", "--accent"]) expect(ratio(P(token(scope, name)), P(bg)), `${scope} ${name} on ${surface}`).toBeGreaterThanOrEqual(3);
    }
  });

  it("rejects malformed colours instead of passing them through", () => {
    expect(() => parse("rgba(1, 2, 3, 1.5)")).toThrow();
    expect(() => parse("rgb(300, 0, 0)")).toThrow();
    expect(() => parse("#12")).toThrow();
  });

  it("demo before/after samples do not add to production design debt and hold no production values", () => {
    const source = readFileSync(fileURLToPath(new URL("./color-proposal-samples.tsx", import.meta.url)), "utf8");
    expect(countDebt(source)).toBe(0);
    expect(Object.keys(preview)).toEqual(["note", "historical", "cases"]);
  });
});
