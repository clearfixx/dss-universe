// @vitest-environment node
import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { globalTokens, kanagawaExtensionTokens, semanticTokens } from "@dss/design-system";

const css = readFileSync(new URL("../app/globals.css", import.meta.url), "utf8");
const sharedNames = Object.values(semanticTokens).flatMap((group) =>
  Object.values(group),
);
const extensionNames = Object.values(kanagawaExtensionTokens);

// Inspect declarations in the current token blocks, not arbitrary references
// in component rules. This is a source contract test, not a browser cascade test.
function declarations(selector: string): Map<string, string> {
  const result = new Map<string, string>();
  const blocks = css.replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^{}]*)\}/g);

  for (const [, prelude, body] of blocks) {
    if (prelude.trim().replace(/\s+/g, " ") !== selector) continue;
    for (const [, name, value] of body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
      result.set(name, value.trim());
    }
  }

  return result;
}

const base = declarations('[data-dss-design="v1"], [data-dss-design="kanagawa"]');
const kanagawa = declarations('[data-dss-design="kanagawa"]');
const root = declarations(":root");
const kanagawaControls = declarations(':where([data-dss-design="kanagawa"])');

describe("semantic CSS token contract", () => {
  it("uses unique CSS property names across the shared and extension contracts", () => {
    const names = [...sharedNames, ...extensionNames];
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^--[a-z][a-z0-9-]*$/);
  });

  it("declares every shared token in the common v1/Kanagawa baseline", () => {
    expect(base.size).toBeGreaterThan(0);
    expect(sharedNames.filter((name) => !base.get(name))).toEqual([]);
  });

  it("resolves shared names through the Kanagawa overrides or baseline", () => {
    const effective = new Map([...base, ...kanagawa]);
    expect(sharedNames.filter((name) => !effective.get(name))).toEqual([]);
  });

  it("keeps Kanagawa-only extensions outside the shared baseline", () => {
    const effective = new Map([...kanagawa, ...kanagawaControls]);
    expect(extensionNames.filter((name) => !effective.get(name))).toEqual([]);
    expect(extensionNames.filter((name) => base.has(name))).toEqual([]);
  });

  it("declares the control size contract on :root and in the baseline with equal legacy and v1 values", () => {
    const names = Object.values(semanticTokens.control);
    expect(names.filter((name) => !root.get(name))).toEqual([]);
    expect(names.filter((name) => root.get(name) !== base.get(name))).toEqual([]);
  });

  it("overrides every control token in Kanagawa and keeps the heights ascending in each scope", () => {
    const names = Object.values(semanticTokens.control);
    expect(names.filter((name) => !kanagawa.get(name))).toEqual([]);
    const heights = [semanticTokens.control.xs, semanticTokens.control.sm, semanticTokens.control.md, semanticTokens.control.lg];
    for (const scope of [base, kanagawa]) {
      const values = heights.map((name) => Number.parseInt(scope.get(name) ?? "", 10));
      expect(values).toEqual([...values].sort((a, b) => a - b));
      expect(new Set(values).size).toBe(4);
    }
  });

  it("declares the C-01 colour tokens in all three scopes (root, shared baseline, Kanagawa)", () => {
    const names = [
      semanticTokens.color.destructiveForeground,
      semanticTokens.color.destructiveSoft,
      semanticTokens.color.successSoft,
      semanticTokens.color.warningSoft,
      semanticTokens.color.infoSoft,
    ];
    expect(names.filter((name) => !root.get(name))).toEqual([]);
    expect(names.filter((name) => !base.get(name))).toEqual([]);
    expect(names.filter((name) => !kanagawa.get(name))).toEqual([]);
  });

  it("exposes the C-01 colours as Tailwind utilities in @theme inline", () => {
    for (const name of ["destructive-foreground", "destructive-soft", "success-soft", "warning-soft", "info-soft"]) {
      expect(css).toContain(`--color-${name}: var(--${name});`);
    }
  });

  it("declares scope-independent tokens on :root and uses them in overlays", () => {
    const names = Object.values(globalTokens).flatMap((group) => Object.values(group));
    expect(names.filter((name) => !root.get(name))).toEqual([]);
    expect(Number(root.get(globalTokens.layer.overlay))).toBeGreaterThan(
      Number(root.get(globalTokens.layer.raised)),
    );
  });
});
