// @vitest-environment node
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { countDebt, DEBT_ROOTS, findRegressions, isDebtSource, shouldUpdateBaseline } from "./design-debt";
import { scanDebt } from "./design-debt-scan";

/**
 * Ratchet: unapproved palette utilities and colour literals may only decrease
 * per file. Roots, file types, exclusions and limits are documented in
 * docs/design/DESIGN_SYSTEM.md ("Colour ratchet"). Existing debt is recorded in
 * design-debt-baseline.json with repository-relative paths. After removing
 * debt, refresh the baseline (explicit opt-in, never automatic):
 *   DSS_UPDATE_DEBT_BASELINE=1 pnpm --filter @dss/web exec vitest run src/config/design-debt-ratchet.spec.ts
 */
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));
const baselinePath = fileURLToPath(new URL("./design-debt-baseline.json", import.meta.url));

const FORBIDDEN = [
  // Directional and logical borders
  ...["x", "y", "t", "r", "b", "l", "s", "e"].map((side) => `border-${side}-red-500`),
  "border-blue-500",
  // Ring family and dividers
  "ring-violet-500",
  "ring-offset-red-500",
  "inset-ring-sky-300",
  "divide-slate-700",
  // Other colour utilities
  "bg-amber-950",
  "text-emerald-50",
  "outline-pink-400",
  "fill-lime-600",
  "stroke-teal-300",
  "decoration-orange-500",
  "accent-fuchsia-500",
  "caret-indigo-500",
  "shadow-zinc-900",
  "inset-shadow-gray-800",
  "drop-shadow-stone-700",
  "text-shadow-neutral-600",
  "from-cyan-500",
  "via-rose-500",
  "to-purple-500",
  // Names added in Tailwind v4.2+
  "bg-taupe-500",
  "text-mauve-300",
  "border-olive-400",
  "ring-mist-200",
  // Variants, opacity modifiers, important, arbitrary variants
  "hover:bg-red-500",
  "focus-visible:ring-blue-500/50",
  "dark:border-x-slate-700",
  "md:text-green-600",
  "lg:hover:border-t-violet-500/40",
  "!bg-red-500",
  "[&>svg]:text-red-500",
  "group-hover:divide-red-500",
  // Arbitrary and plain hex colours
  "bg-[#fff]",
  "text-[#1a2b3c]",
  "border-[#12345678]",
];

const ALLOWED = [
  // Semantic tokens
  "bg-card",
  "text-muted-foreground",
  "border-border",
  "border-x-border",
  "ring-ring/50",
  "ring-offset-background",
  "divide-border",
  "bg-primary/80",
  "text-destructive",
  "border-input",
  "bg-field",
  "outline-ring",
  "shadow-md",
  // Width, style, size and unrelated utilities
  "border-x-2",
  "border-t",
  "border-y-4",
  "ring-3",
  "ring-offset-2",
  "divide-y",
  "divide-x-2",
  "outline-2",
  "text-sm",
  "text-base",
  "fill-current",
  "stroke-2",
  "from-50%",
  "to-100%",
  // White and black are not palette steps
  "bg-black/10",
  "text-white",
  // Not Tailwind colour utilities
  "text-red",
  "bg-red-550",
  "custom-bg-red-500",
  "bg-red-5000",
  // Fragment links
  'href="#section-1"',
];

describe("design debt matcher", () => {
  it.each(FORBIDDEN)("counts %s", (utility) => {
    expect(countDebt(`<div className="p-2 ${utility} m-1" />`)).toBe(1);
  });

  it.each(ALLOWED)("allows %s", (utility) => {
    expect(countDebt(`<div className="p-2 ${utility} m-1" />`)).toBe(0);
  });

  it("counts every occurrence, in CSS and in plain strings as well", () => {
    expect(countDebt("a { @apply bg-red-500 text-blue-400; color: #fff; border-color: #1A2B3C }")).toBe(4);
    expect(countDebt('const cls = "border-t-violet-500 divide-slate-500"')).toBe(2);
  });
});

describe("design debt sources", () => {
  it.each([
    "apps/web/src/features/a.tsx",
    "apps/web/src/features/model.ts",
    "apps/web/src/features/a.module.css",
    "packages/design-system/src/recipes/card.ts",
    "packages/design-system/src/tokens/semantic-tokens.ts",
  ])("scans %s", (path) => {
    expect(isDebtSource(path)).toBe(true);
  });

  it.each([
    "apps/web/src/features/a.spec.tsx",
    "apps/web/src/features/a.spec.ts",
    "apps/web/src/features/a.test.ts",
    "packages/design-system/src/recipes/card.spec.ts",
    "apps/web/src/types.d.ts",
    "apps/web/src/app/globals.css",
    "apps/web/src/features/data.json",
    "apps/web/src/features/readme.md",
  ])("skips %s", (path) => {
    expect(isDebtSource(path)).toBe(false);
  });

  it("excludes only the token stylesheet, not other CSS with the same name", () => {
    expect(isDebtSource("apps/web/src/features/forum/globals.css")).toBe(true);
  });

  it("covers both source roots", () => {
    expect(DEBT_ROOTS).toEqual(["apps/web/src", "packages/design-system/src"]);
  });
});

describe("design debt comparison", () => {
  const baseline = { "apps/web/src/features/a.tsx": 2, "apps/web/src/features/b.tsx": 1 };

  it("passes when nothing grows and when debt shrinks or disappears", () => {
    expect(findRegressions({ ...baseline }, baseline)).toEqual([]);
    expect(findRegressions({ "apps/web/src/features/a.tsx": 1 }, baseline)).toEqual([]);
    expect(findRegressions({}, baseline)).toEqual([]);
  });

  it("fails when an existing file gains debt", () => {
    expect(findRegressions({ ...baseline, "apps/web/src/features/a.tsx": 3 }, baseline)).toEqual([
      "apps/web/src/features/a.tsx: 3 > 2",
    ]);
  });

  it("fails for a new file, in any root", () => {
    expect(
      findRegressions(
        { ...baseline, "packages/design-system/src/recipes/card.ts": 1, "apps/web/src/features/new.ts": 2 },
        baseline,
      ),
    ).toEqual([
      "packages/design-system/src/recipes/card.ts: 1 > 0",
      "apps/web/src/features/new.ts: 2 > 0",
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

describe("design debt scan on a temporary file tree", () => {
  let root: string;

  const put = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  };

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "dss-debt-"));
    put("apps/web/src/features/clean.tsx", '<p className="bg-card text-muted-foreground" />');
    put("packages/design-system/src/recipes/clean.ts", 'export const x = "bg-primary text-primary-foreground";');
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("finds nothing in a clean tree", () => {
    expect(scanDebt(root)).toEqual({});
  });

  it("detects a new .ts, .tsx and .css file in the web root", () => {
    put("apps/web/src/features/model.ts", 'export const c = "text-red-500";');
    put("apps/web/src/features/view.tsx", '<i className="border-x-blue-500" />');
    put("apps/web/src/features/view.module.css", ".a { color: #abcdef; }");
    expect(scanDebt(root)).toEqual({
      "apps/web/src/features/model.ts": 1,
      "apps/web/src/features/view.module.css": 1,
      "apps/web/src/features/view.tsx": 1,
    });
  });

  it("detects a new recipe with a palette utility in the design-system root", () => {
    put("packages/design-system/src/recipes/card.ts", 'export const card = "bg-slate-900 ring-offset-red-500";');
    const current = scanDebt(root);
    expect(current).toEqual({ "packages/design-system/src/recipes/card.ts": 2 });
    expect(findRegressions(current, {})).toEqual(["packages/design-system/src/recipes/card.ts: 2 > 0"]);
  });

  it("does not let a class move from a component into a recipe", () => {
    put("apps/web/src/features/old.tsx", '<b className="bg-red-500" />');
    const baseline = scanDebt(root);
    expect(baseline).toEqual({ "apps/web/src/features/old.tsx": 1 });

    put("apps/web/src/features/old.tsx", '<b className="bg-card" />');
    put("packages/design-system/src/recipes/moved.ts", 'export const moved = "bg-red-500";');
    expect(findRegressions(scanDebt(root), baseline)).toEqual(["packages/design-system/src/recipes/moved.ts: 1 > 0"]);
  });

  it("ignores tests, declarations, the token stylesheet and build output", () => {
    put("apps/web/src/features/view.spec.tsx", '<i className="bg-red-500" />');
    put("apps/web/src/features/model.test.ts", 'export const c = "#ffffff";');
    put("packages/design-system/src/recipes/card.spec.ts", 'export const c = "bg-red-500";');
    put("apps/web/src/types.d.ts", 'declare const c: "bg-red-500";');
    put("apps/web/src/app/globals.css", ":root { --a: #ffffff; }");
    put("apps/web/src/node_modules/pkg/index.ts", 'export const c = "bg-red-500";');
    put("packages/design-system/src/dist/index.ts", 'export const c = "bg-red-500";');
    put("apps/web/src/features/data.json", '{"c":"bg-red-500"}');
    expect(scanDebt(root)).toEqual({});
  });

  it("scans the stylesheet named globals.css outside the token location", () => {
    put("apps/web/src/features/forum/globals.css", ".a { color: #ffffff; }");
    expect(scanDebt(root)).toEqual({ "apps/web/src/features/forum/globals.css": 1 });
  });

  it("uses repository-relative paths with forward slashes only", () => {
    put("apps/web/src/features/deep/er/model.ts", 'export const c = "text-red-500";');
    expect(Object.keys(scanDebt(root))).toEqual(["apps/web/src/features/deep/er/model.ts"]);
  });

  it("fails loudly when a source root is missing", () => {
    rmSync(join(root, "packages"), { recursive: true });
    expect(() => scanDebt(root)).toThrow(/packages\/design-system\/src/);
  });
});

describe("design debt ratchet on the source tree", () => {
  it("does not add debt and does not rewrite the baseline in a normal run", () => {
    const current = scanDebt(repoRoot);
    if (shouldUpdateBaseline(process.env)) {
      writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
      return;
    }
    expect(existsSync(baselinePath)).toBe(true);
    const before = readFileSync(baselinePath, "utf8");
    const baseline = JSON.parse(before) as Record<string, number>;
    expect(findRegressions(current, baseline)).toEqual([]);
    expect(readFileSync(baselinePath, "utf8")).toBe(before);
    for (const file of Object.keys(baseline)) {
      expect(file.startsWith("apps/web/src/") || file.startsWith("packages/design-system/src/")).toBe(true);
    }
  });
});
