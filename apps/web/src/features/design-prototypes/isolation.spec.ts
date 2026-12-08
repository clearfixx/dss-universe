// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

const src = fileURLToPath(new URL("../../", import.meta.url));
const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) && !/\.spec\./.test(name) ? [path] : [];
  });
const rel = (path: string) => path.slice(src.length).replace(/\\/g, "/");

describe("Design Studio isolation", () => {
  const studioFiles = [...walk(join(src, "features/design-prototypes")), ...walk(join(src, "components/design/studio"))];

  it("keeps production code independent from the registry, fixtures and the Studio runtime", () => {
    const offenders = walk(src)
      .filter((file) => !rel(file).startsWith("features/design-prototypes/") && !rel(file).startsWith("components/design/studio/") && !rel(file).startsWith("app/command-deck/design/prototypes/"))
      .filter((file) => /design-prototypes|components\/design\/studio/.test(readFileSync(file, "utf8")))
      .map(rel);
    // Only the Command Deck navigation may name the Studio route (a string, not an import).
    expect(offenders.filter((path) => !/command-deck-navigation\.ts$/.test(path))).toEqual([]);
  });

  it("performs no production mutations or data fetching from prototypes", () => {
    for (const file of studioFiles) {
      const text = readFileSync(file, "utf8");
      expect(text, rel(file)).not.toMatch(/\bfetch\(|XMLHttpRequest|useMutation|useQuery|@apollo|gql`|"use server"|server-only|localStorage|sessionStorage|document\.cookie/);
      expect(text, rel(file)).not.toMatch(/\beval\(|new Function\(/);
    }
  });

  it("composes shared UI only: no second copy of a shared component", () => {
    const shared = readdirSync(join(src, "components/ui")).filter((name) => name.endsWith(".tsx") && !name.includes(".spec.")).map((name) => name.replace(/\.tsx$/, ""));
    const declared = studioFiles.flatMap((file) => [...readFileSync(file, "utf8").matchAll(/(?:function|const)\s+(Button|Input|Select|Card|Badge|AvatarGroup|Dialog|Tabs|Popover|Tooltip|Skeleton)\b/g)].map((m) => `${rel(file)}:${m[1]}`));
    expect(declared).toEqual([]);
    expect(shared).toContain("avatar-group");
  });

  it("loads prototypes only through literal dynamic imports in the registry", () => {
    const registry = readFileSync(join(src, "features/design-prototypes/registry.ts"), "utf8");
    for (const match of registry.matchAll(/import\(([^)]*)\)/g)) expect(match[1]).toMatch(/^"\.\/[a-z0-9-]+\/prototype"$/);
  });
});
