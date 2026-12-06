// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

import { countDebt, findRegressions, shouldUpdateBaseline } from "./design-debt";

/**
 * Ratchet: unapproved palette utilities and hex literals may only decrease.
 * Existing debt is recorded per file in design-debt-baseline.json; new files
 * and increases fail. Use semantic tokens (bg-card, text-muted-foreground,
 * text-destructive, ...) instead. After removing debt, refresh the baseline:
 *   DSS_UPDATE_DEBT_BASELINE=1 pnpm --filter @dss/web exec vitest run src/config/design-debt-ratchet.spec.ts
 */
const srcRoot = fileURLToPath(new URL("..", import.meta.url));
const baselinePath = fileURLToPath(new URL("./design-debt-baseline.json", import.meta.url));

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx|css)$/.test(name) && !/\.spec\.tsx$/.test(name) && name !== "globals.css") out.push(full);
  }
  return out;
}

function measure(): Record<string, number> {
  const result: Record<string, number> = {};
  for (const file of walk(srcRoot)) {
    const count = countDebt(readFileSync(file, "utf8"));
    if (count > 0) result[relative(srcRoot, file).split(sep).join("/")] = count;
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
}

describe("design debt counting", () => {
  it("counts palette utilities, including variants and opacity suffixes", () => {
    expect(countDebt('<div className="bg-slate-900 hover:text-red-400 border-violet-500/40" />')).toBe(3);
  });

  it("counts 3- and 6-digit hex literals", () => {
    expect(countDebt("color: #fff; background: #1A2B3C;")).toBe(2);
  });

  it("ignores semantic tokens, unrelated utilities and fragment links", () => {
    expect(
      countDebt('<a href="#section-1" className="bg-card text-muted-foreground border-border p-4 text-sm">x</a>'),
    ).toBe(0);
    expect(countDebt("bg-white text-black")).toBe(0);
  });
});

describe("design debt comparison", () => {
  const baseline = { "features/a.tsx": 2, "features/b.tsx": 1 };

  it("passes when nothing grows and when debt shrinks or disappears", () => {
    expect(findRegressions({ "features/a.tsx": 2, "features/b.tsx": 1 }, baseline)).toEqual([]);
    expect(findRegressions({ "features/a.tsx": 1 }, baseline)).toEqual([]);
    expect(findRegressions({}, baseline)).toEqual([]);
  });

  it("fails when an existing file gains palette utilities", () => {
    expect(findRegressions({ "features/a.tsx": 3, "features/b.tsx": 1 }, baseline)).toEqual([
      "features/a.tsx: 3 > 2",
    ]);
  });

  it("fails when a new file introduces palette utilities or hex literals", () => {
    const added = countDebt('<p className="text-red-500">#ff0000</p>');
    expect(added).toBe(2);
    expect(findRegressions({ ...baseline, "features/new.tsx": added }, baseline)).toEqual([
      "features/new.tsx: 2 > 0",
    ]);
  });

  it("fails when hex literals are added to a file that had none recorded", () => {
    expect(findRegressions({ "features/c.css": countDebt("a { color: #123456 }") }, baseline)).toEqual([
      "features/c.css: 1 > 0",
    ]);
  });
});

describe("design debt baseline update", () => {
  it("is allowed only with the explicit opt-in value", () => {
    expect(shouldUpdateBaseline({})).toBe(false);
    expect(shouldUpdateBaseline({ DSS_UPDATE_DEBT_BASELINE: "" })).toBe(false);
    expect(shouldUpdateBaseline({ DSS_UPDATE_DEBT_BASELINE: "true" })).toBe(false);
    expect(shouldUpdateBaseline({ DSS_UPDATE_DEBT_BASELINE: "1" })).toBe(true);
  });
});

describe("design debt ratchet on the source tree", () => {
  it("does not add debt and does not rewrite the baseline in a normal run", () => {
    const current = measure();
    if (shouldUpdateBaseline(process.env)) {
      writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
      return;
    }
    expect(existsSync(baselinePath)).toBe(true);
    const before = readFileSync(baselinePath, "utf8");
    const baseline = JSON.parse(before) as Record<string, number>;
    expect(findRegressions(current, baseline)).toEqual([]);
    expect(readFileSync(baselinePath, "utf8")).toBe(before);
  });
});
