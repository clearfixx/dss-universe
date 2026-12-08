import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { composite, contrastRatio, grade, isHexColor, parseCssRgb, parseHex, toHex } from "./color-math";
import { BUILTIN_PALETTES, HTML_ORIGINAL, KANAGAWA_CURRENT, KANAGAWA_REFINED, TOKENS, TOKEN_IDS, paletteStyle } from "./palettes";
import { evaluatePairs } from "./pairs";
import { resolveToken } from "./resolve";
import { STORAGE_KEY, changedIds, exportCss, exportJson, loadState, parsePaletteJson, saveState } from "./storage";

describe("colour maths", () => {
  it("parses and formats hex colours, including short and alpha forms", () => {
    expect(parseHex("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(toHex(parseHex("#17171F")!)).toBe("#17171f");
    expect(parseHex("#00000080")!.a).toBeCloseTo(0.502, 2);
    expect(parseHex("red")).toBeNull();
    expect(isHexColor("#12345")).toBe(false);
  });
  it("matches the WCAG reference ratios", () => {
    expect(contrastRatio(parseHex("#000")!, parseHex("#fff")!)).toBeCloseTo(21, 5);
    expect(contrastRatio(parseHex("#777")!, parseHex("#fff")!)).toBeCloseTo(4.48, 2);
    expect(grade(4.499).aa).toBe(false);
    expect(grade(4.5).aa).toBe(true);
    expect(grade(7).aaa).toBe(true);
    expect(grade(3).aaLarge).toBe(true);
  });
  it("composites translucent colours on the real surface", () => {
    const half = composite({ r: 255, g: 255, b: 255, a: 0.5 }, { r: 0, g: 0, b: 0, a: 1 });
    expect(Math.round(half.r)).toBe(128);
    // white at 50% over black reads as mid grey, not as white on black
    expect(contrastRatio({ r: 255, g: 255, b: 255, a: 0.5 }, { r: 0, g: 0, b: 0, a: 1 })).toBeLessThan(6);
  });
  it("reads computed rgb() strings", () => {
    expect(parseCssRgb("rgb(27, 26, 34)")).toEqual({ r: 27, g: 26, b: 34, a: 1 });
    expect(parseCssRgb("rgba(0, 0, 0, 0.5)")!.a).toBe(0.5);
  });
});

describe("palettes", () => {
  it("preset A is exactly the Kanagawa scope in globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const block = css.slice(css.indexOf("/* DFR Palette Lab only."), css.indexOf("/* Controls lab: scoped component defaults"));
    const declared = new Map([...block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim()] as const));
    for (const token of TOKENS) {
      const expected = declared.get(token.id);
      // Only tokens declared in this block are compared; derived ones are declared elsewhere in the scope.
      if (expected !== undefined) expect(KANAGAWA_CURRENT[token.id], token.id).toBe(expected);
    }
    for (const id of ["background", "card", "popover", "primary", "border", "input", "ring", "shell-surface", "dss-field"]) expect(declared.has(id), id).toBe(true);
  });
  it("covers every token in every built-in palette with valid values", () => {
    for (const palette of BUILTIN_PALETTES) for (const token of TOKENS) expect(palette.values[token.id], `${palette.id}.${token.id}`).toBeTruthy();
    expect(TOKEN_IDS.size).toBe(TOKENS.length);
  });
  it("preset B and C carry the owner's documented values", () => {
    expect(HTML_ORIGINAL).toMatchObject({ background: "#17171f", card: "#23222d", foreground: "#dedbe5", "muted-foreground": "#a09baa", primary: "#a18bc9", "primary-foreground": "#191722", border: "#2d2b36" });
    expect(KANAGAWA_REFINED).toMatchObject({ "shell-surface": "#201f29", "dss-field": "#282733", popover: "#2d2b38", muted: "#32303e", "dss-menu-active": "#393545", foreground: "#e6e2ed" });
  });
  it("resolves derived tokens and survives cycles", () => {
    expect(toHex(resolveToken(KANAGAWA_CURRENT, "dss-menu-active")!)).toBe("#34313f");
    expect(resolveToken({ ...KANAGAWA_CURRENT, muted: "var(--accent)", accent: "var(--muted)" }, "muted")).toBeNull();
  });
  it("styles only colour tokens (never typography)", () => {
    expect(Object.keys(paletteStyle(KANAGAWA_CURRENT)).every((name) => !/font|text-size|leading/.test(name))).toBe(true);
  });
  it("editing one palette never mutates another", () => {
    const before = JSON.stringify(HTML_ORIGINAL);
    const edited = { ...KANAGAWA_REFINED, background: "#000000" };
    expect(edited.background).toBe("#000000");
    expect(JSON.stringify(HTML_ORIGINAL)).toBe(before);
    expect(KANAGAWA_REFINED.background).toBe("#17171f");
  });
});

describe("inspector", () => {
  it("flags failing text pairs and never auto-fixes", () => {
    const bad = { ...KANAGAWA_CURRENT, foreground: "#2a2a30", "card-foreground": "#2a2a30" };
    const results = evaluatePairs(bad);
    expect(results.find((r) => r.pair.id === "t1")!.problem).toBe(true);
    expect(bad.foreground).toBe("#2a2a30");
  });
  it("treats decorative borders as informational, not failures", () => {
    for (const result of evaluatePairs(KANAGAWA_CURRENT).filter((r) => r.pair.kind === "decorative" || r.pair.kind === "surface")) expect(result.problem).toBe(false);
  });
  it("evaluates with translucent values over the actual surface", () => {
    const results = evaluatePairs({ ...KANAGAWA_CURRENT, "muted-foreground": "#ffffff80" });
    expect(results.find((r) => r.pair.id === "t9")!.grade!.ratio).toBeLessThan(12);
  });
});

describe("storage and import/export", () => {
  it("rejects invalid imports and drops unknown tokens", () => {
    expect(parsePaletteJson("nope").ok).toBe(false);
    expect(parsePaletteJson('{"tokens":{"background":"red"}}').ok).toBe(false);
    expect(parsePaletteJson('{"tokens":{"background":"var(--background)"}}').ok).toBe(false);
    expect(parsePaletteJson('{"tokens":{"muted":"var(--accent)","accent":"var(--muted)"}}').ok).toBe(false);
    const ok = parsePaletteJson('{"name":"X","tokens":{"--background":"#101010","bogus":"#fff"}}');
    expect(ok.ok && ok.values.background).toBe("#101010");
    expect(ok.ok && ok.warnings.length).toBe(1);
  });
  it("round-trips JSON and exports only changed tokens", () => {
    const palette = { name: "T", values: { ...HTML_ORIGINAL, background: "#101010" } };
    const parsed = parsePaletteJson(exportJson(palette));
    expect(parsed.ok && parsed.values).toEqual(palette.values);
    expect(changedIds(palette.values, HTML_ORIGINAL)).toEqual(["background"]);
    expect(Object.keys(JSON.parse(exportJson(palette, HTML_ORIGINAL)).tokens)).toEqual(["background"]);
    expect(exportCss(palette, HTML_ORIGINAL)).toContain("--background: #101010;");
    expect(exportCss(palette, HTML_ORIGINAL)).not.toContain("--card:");
  });
  it("persists custom palettes, sanitises corrupt storage and survives a failing storage", () => {
    const memory = new Map<string, string>();
    const storage = { getItem: (key: string) => memory.get(key) ?? null, setItem: (key: string, value: string) => void memory.set(key, value) };
    expect(saveState(storage, { palettes: [{ id: "custom-1", name: "Mine", builtin: false, values: HTML_ORIGINAL }], left: "custom-1", right: "html-original" })).toBe(true);
    expect(loadState(storage).left).toBe("custom-1");
    memory.set(STORAGE_KEY, '{"palettes":[{"id":"x","name":"Bad","values":{"background":"javascript:1","card":"#000"}}],"left":"gone"}');
    const state = loadState(storage);
    expect(state.palettes[0]!.values.background).toBe(KANAGAWA_CURRENT.background);
    expect(state.left).toBe("kanagawa-current");
    memory.set(STORAGE_KEY, "{broken");
    expect(loadState(storage).palettes).toEqual([]);
    expect(saveState(undefined, { palettes: [], left: "a", right: "b" })).toBe(false);
    expect(saveState({ setItem: () => { throw new Error("quota"); } }, { palettes: [], left: "a", right: "b" })).toBe(false);
  });
});
