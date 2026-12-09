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

/** Static import specifiers of a source file (`from "x"`, `import "x"`, `import("x")`). */
export const importsOf = (source: string): string[] => [...source.matchAll(/(?:from|import)\s*\(?\s*["']([^"']+)["']/g)].map((match) => match[1]!);

const DENIED = /^(?:@\/gql(?:\/|$)|@\/lib\/apollo|@apollo\/|@tanstack\/react-query|next\/headers|server-only|@\/features\/(?!design-prototypes)|@\/app\/)/;
/** Prototype code may only compose shared UI: React, icons, shared UI components, class helper, recipes, relative files. */
const PROTOTYPE_ALLOWED = /^(?:react|lucide-react|@dss\/design-system|@\/components\/ui\/[\w-]+|@\/lib\/utils|\.{1,2}(?:\/.*)?)$/;
export const deniedImports = (source: string) => importsOf(source).filter((specifier) => DENIED.test(specifier));
export const disallowedPrototypeImports = (source: string) => importsOf(source).filter((specifier) => !PROTOTYPE_ALLOWED.test(specifier));

describe("import guards (positive and negative examples)", () => {
  it("finds denied data-layer imports in Studio infrastructure", () => {
    const bad = [
      'import { gql } from "@/gql/graphql";', 'import { getClient } from "@/lib/apollo/rsc-client";', 'import { useMutation } from "@apollo/client";',
      'import { useQuery } from "@tanstack/react-query";', 'import { cookies } from "next/headers";', 'import "server-only";',
      'import { saveRanking } from "@/features/forum/forum-actions";', 'const x = await import("@/features/command-deck/command-deck-actions");',
    ];
    for (const line of bad) expect(deniedImports(line), line).not.toEqual([]);
    const good = ['import { Button } from "@/components/ui/button";', 'import type { PrototypeProps } from "../types";', 'import { x } from "@/features/design-prototypes/registry";', 'import Link from "next/link";'];
    for (const line of good) expect(deniedImports(line), line).toEqual([]);
  });

  it("restricts prototype folders to shared UI imports", () => {
    for (const line of ['import { x } from "@/features/forum/api";', 'import axios from "axios";', 'import { y } from "@/components/shell/shell-breadcrumbs";', 'import { z } from "next/navigation";']) {
      expect(disallowedPrototypeImports(line), line).not.toEqual([]);
    }
    for (const line of ['import { Button } from "@/components/ui/button";', 'import { useState } from "react";', 'import { smokeItems } from "./fixtures";', 'import type { P } from "../types";', 'import { Icon } from "lucide-react";', 'import { cn } from "@/lib/utils";']) {
      expect(disallowedPrototypeImports(line), line).toEqual([]);
    }
  });
});

describe("Design Studio isolation (source-level guards, not a runtime sandbox)", () => {
  const studioFiles = [...walk(join(src, "features/design-prototypes")), ...walk(join(src, "components/design/studio"))];

  it("keeps production code independent from the registry, fixtures and the Studio runtime", () => {
    const offenders = walk(src)
      .filter((file) => !rel(file).startsWith("features/design-prototypes/") && !rel(file).startsWith("components/design/studio/") && !rel(file).startsWith("app/command-deck/design/prototypes/"))
      .filter((file) => /design-prototypes|components\/design\/studio/.test(readFileSync(file, "utf8")))
      .map(rel);
    // Only the Command Deck navigation may name the Studio route (a string, not an import).
    expect(offenders.filter((path) => !/command-deck-navigation\.ts$/.test(path))).toEqual([]);
  });

  it("keeps Studio code away from data containers, API clients, mutation hooks and server code", () => {
    for (const file of studioFiles) expect(deniedImports(readFileSync(file, "utf8")), rel(file)).toEqual([]);
    const prototypeFiles = studioFiles.filter((file) => /^features\/design-prototypes\/[a-z0-9-]+\//.test(rel(file)));
    expect(prototypeFiles.length).toBeGreaterThan(0);
    for (const file of prototypeFiles) expect(disallowedPrototypeImports(readFileSync(file, "utf8")), rel(file)).toEqual([]);
  });

  it("contains no direct network, storage or dynamic-code calls in the current Studio sources", () => {
    for (const file of studioFiles) {
      const text = readFileSync(file, "utf8");
      expect(text, rel(file)).not.toMatch(/\bfetch\(|XMLHttpRequest|useMutation|useQuery|@apollo|gql`|"use server"|server-only|sessionStorage|document\.cookie/);
      // Web storage is allowed in exactly one file: the Color Lab palette store (owner requirement for DS-Studio Color Lab).
      if (!/color-lab\/storage\.ts$/.test(rel(file))) expect(text, rel(file)).not.toMatch(/localStorage/);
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
