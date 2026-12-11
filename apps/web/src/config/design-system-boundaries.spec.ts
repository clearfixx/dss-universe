// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { CATALOG } from "@/components/design/component-catalog-data";

const web = join(process.cwd(), "src");
const read = (folder: string, keep: (name: string) => boolean) =>
  readdirSync(folder).filter(keep).map((name) => [name, readFileSync(join(folder, name), "utf8")] as const);
const source = (name: string) => /\.tsx?$/.test(name) && !name.includes(".spec.");

const recipes = read(join(process.cwd(), "../../packages/design-system/src/recipes"), source);
const components = read(join(web, "components/ui"), source);
const kit = read(join(web, "components/design"), source).map(([, text]) => text).join("\n");
const shared = components.map(([name]) => name.replace(/\.tsx$/, "")).filter((name) => name !== "design-scope");

describe("design system boundaries", () => {
  it("lists every shared component in the catalogue and nothing that does not exist", () => {
    const listed = new Set(CATALOG.flatMap((entry) => entry.files));
    expect([...listed].sort()).toEqual([...shared].sort());
  });

  it("demonstrates every shared component with the real module", () => {
    const missing = shared.filter((name) => !kit.includes(`"@/components/ui/${name}"`));
    expect(missing).toEqual([]);
  });

  // Readiness for a Theme Engine: a theme is a set of token values, never a branch or a literal in a component.
  it.each([...recipes, ...components].filter(([name]) => name !== "design-scope.tsx"))("%s names no theme and no literal colour", (_name, text) => {
    const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, "");
    expect(code).not.toMatch(/kanagawa/i);
    expect(code).not.toMatch(/#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|oklch)\(/i);
    expect(code).not.toMatch(/\b(?:bg|text|border|ring|fill|stroke)-(?:slate|gray|zinc|violet|purple|indigo|blue|cyan|red|green|amber|yellow)-\d{2,3}\b/);
  });
});
