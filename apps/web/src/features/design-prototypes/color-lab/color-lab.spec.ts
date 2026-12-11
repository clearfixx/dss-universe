import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { composite, contrastRatio, grade, isHexColor, parseCssRgb, parseHex, toHex } from "./color-math";
import { BUILTIN_PALETTES, HTML_ORIGINAL, KANAGAWA_CURRENT, KANAGAWA_REFINED, KANAGAWA_VIOLET_ELEVATION, TOKENS, TOKEN_IDS, paletteStyle } from "./palettes";
import { hubFrameCss } from "./hub-frame";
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
  it("preset D is exactly the Kanagawa scope in globals.css", () => {
    const css = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
    const block = css.slice(css.indexOf("/* Kanagawa Violet Elevation v1.0"), css.indexOf("/* Controls lab: scoped component defaults"));
    const declared = new Map([...block.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim()] as const));
    const normalise = (value: string): string => {
      const hsl = /^hsl\(([\d.]+)deg ([\d.]+)% ([\d.]+)%\)$/.exec(value);
      if (hsl) {
        const [r, g, b] = hslToRgb(Number(hsl[1]), Number(hsl[2]), Number(hsl[3]));
        return toHex({ r: r!, g: g!, b: b!, a: 1 });
      }
      return value === "transparent" ? "#00000000" : value;
    };
    for (const token of TOKENS) {
      const expected = declared.get(token.id);
      // Tokens declared outside this block (shared v1/Kanagawa block) are not compared here.
      if (expected !== undefined) expect(normalise(KANAGAWA_VIOLET_ELEVATION[token.id]!), token.id).toBe(normalise(expected));
    }
    for (const id of ["background", "foreground", "card", "popover", "border", "input", "dss-surface-sidebar", "dss-surface-navbar", "dss-nav-active", "dss-text-metadata", "dss-button-secondary-fg"]) expect(declared.has(id), id).toBe(true);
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

function hslToRgb(h: number, s: number, l: number): number[] {
  const sat = s / 100, light = l / 100, c = (1 - Math.abs(2 * light - 1)) * sat, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = light - c / 2;
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x];
  return [r, g, b].map((value) => (value + m) * 255);
}

describe("preset D — Kanagawa Violet Elevation", () => {
  const approved = { "dss-surface-sidebar": [240, 13.73, 10], background: [240, 12.68, 13.92], "dss-surface-navbar": [246, 12, 16.5], card: [246, 10.2, 19.22] } as const;

  it("is the fourth built-in preset and leaves A, B and C untouched", () => {
    expect(BUILTIN_PALETTES.map((palette) => palette.id)).toEqual(["kanagawa-current", "html-original", "kanagawa-refined", "kanagawa-violet-elevation"]);
    expect(BUILTIN_PALETTES[3]!.name).toBe("D — Kanagawa Violet Elevation v1.0");
    expect(KANAGAWA_CURRENT.background).toBe("#1b1a22");
    expect(KANAGAWA_CURRENT.card).toBe("#22212b");
  });
  it("holds the approved typography and button colours", () => {
    expect(KANAGAWA_VIOLET_ELEVATION).toMatchObject({ foreground: "#dcd7ba", "muted-foreground": "#aea8bf", primary: "#957fb8", "primary-foreground": "#16161d", "dss-button-secondary-fg": "#c8c093", "dss-button-secondary-border": "#514d60", "dss-button-secondary-bg": "#00000000" });
  });
  it("passes AA for every text pair, including metadata, and never fails text by auto-correction", () => {
    expect(evaluatePairs(KANAGAWA_VIOLET_ELEVATION).filter((result) => result.pair.kind === "text" && result.problem).map((result) => result.pair.id)).toEqual([]);
  });
  it("holds the approved hsl values (conversion error under half a colour step)", () => {
    for (const [id, hsl] of Object.entries(approved)) {
      const expected = hslToRgb(...(hsl as unknown as [number, number, number]));
      const actual = resolveToken(KANAGAWA_VIOLET_ELEVATION, id)!;
      for (const [index, channel] of [actual.r, actual.g, actual.b].entries()) expect(Math.abs(channel - expected[index]!), id + " channel " + index).toBeLessThan(0.5);
    }
  });
  it("orders the surfaces Sidebar < Page < Navbar < Card by luminance", () => {
    const luminance = (id: string) => { const c = resolveToken(KANAGAWA_VIOLET_ELEVATION, id)!; return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; };
    expect(luminance("dss-surface-sidebar")).toBeLessThan(luminance("background"));
    expect(luminance("background")).toBeLessThan(luminance("dss-surface-navbar"));
    expect(luminance("dss-surface-navbar")).toBeLessThan(luminance("card"));
  });
  it("controls Navbar and Sidebar independently of each other and of the legacy shell surface", () => {
    const edited = { ...KANAGAWA_VIOLET_ELEVATION, "dss-surface-navbar": "#101010" };
    expect(toHex(resolveToken(edited, "dss-surface-sidebar")!)).toBe("#16161d");
    expect(toHex(resolveToken(edited, "dss-surface-navbar")!)).toBe("#101010");
    expect(KANAGAWA_CURRENT["shell-surface"]).toBe("#17161d");
  });
  it("older presets fall back so that Sidebar follows the legacy shell surface and Navbar follows Card", () => {
    expect(KANAGAWA_CURRENT["dss-surface-sidebar"]).toBe("var(--shell-surface)");
    expect(KANAGAWA_CURRENT["dss-surface-navbar"]).toBe("var(--card)");
    expect(toHex(resolveToken(KANAGAWA_CURRENT, "dss-surface-navbar")!)).toBe(KANAGAWA_CURRENT.card);
  });
  it("inspector reports the new surfaces", () => {
    const ids = evaluatePairs(KANAGAWA_VIOLET_ELEVATION).map((result) => result.pair.id);
    for (const id of ["t23", "t25", "s7", "s8", "s9", "s10"]) expect(ids).toContain(id);
  });
});

describe("rendering fidelity", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), "src", path), "utf8");
  it("the Hub draws its surfaces with tokens, never with a derived colour-mix", () => {
    const source = read("features/design-prototypes/community-hub-hero/prototype.tsx") + read("features/design-prototypes/community-hub-hero/app-shell-context.tsx");
    expect(source).not.toContain("bg-[color-mix");
    expect(source).toContain("bg-surface-sidebar");
    expect(source).toContain("bg-surface-navbar");
    expect(read("features/design-prototypes/community-hub-hero/prototype.tsx")).toContain("overflow-hidden bg-background");
  });
  it("the theme maps the independent shell surfaces with the previous surfaces as fallback", () => {
    const css = read("app/globals.css");
    expect(css).toContain("--color-surface-sidebar: var(--dss-surface-sidebar, var(--shell-surface, var(--background)));");
    expect(css).toContain("--color-surface-navbar: var(--dss-surface-navbar, var(--card));");
  });
  it("the frame stylesheet carries every token and out-ranks the design scope", () => {
    const css = hubFrameCss(KANAGAWA_VIOLET_ELEVATION);
    expect(css.startsWith("[data-dss-design][data-dss-design]{")).toBe(true);
    for (const token of TOKENS) expect(css).toContain("--" + token.id + ":");
    expect(css).toContain("--background:#1f1f28;");
  });
});
