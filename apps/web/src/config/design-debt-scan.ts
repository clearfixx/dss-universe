import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { countDebt, DEBT_ROOTS, isDebtSource, type DebtMap } from "./design-debt";

const SKIPPED_DIRECTORIES = new Set(["node_modules", "dist", ".next", "coverage"]);

function walk(directory: string, relative: string, out: Record<string, number>): void {
  for (const name of readdirSync(directory).sort()) {
    const full = join(directory, name);
    const key = `${relative}/${name}`;
    if (statSync(full).isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(name)) walk(full, key, out);
    } else if (isDebtSource(key)) {
      const count = countDebt(readFileSync(full, "utf8"));
      if (count > 0) out[key] = count;
    }
  }
}

/**
 * Debt per file under the given source roots. Keys are repository-relative
 * paths with "/" separators on every platform. A missing root is an error:
 * removing a root must not make the ratchet pass silently.
 */
export function scanDebt(repoRoot: string, roots: readonly string[] = DEBT_ROOTS): DebtMap {
  const out: Record<string, number> = {};
  for (const root of roots) {
    if (!statSync(join(repoRoot, root), { throwIfNoEntry: false })?.isDirectory()) {
      throw new Error(`Design debt root is missing: ${root}`);
    }
    walk(join(repoRoot, root), root, out);
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
