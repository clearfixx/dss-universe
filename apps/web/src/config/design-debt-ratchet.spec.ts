// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

import { describe, expect, it } from "vitest";

/**
 * Ratchet: unapproved palette utilities and hex literals may only decrease.
 * Existing debt is recorded per file in design-debt-baseline.json; new files
 * and increases fail. Use semantic tokens (bg-card, text-muted-foreground,
 * text-destructive, ...) instead. Status colours go through --success,
 * --warning and --destructive. After removing debt, refresh the baseline:
 *   DSS_UPDATE_DEBT_BASELINE=1 pnpm --filter @dss/web exec vitest run src/config/design-debt-ratchet.spec.ts
 */
const srcRoot = fileURLToPath(new URL("..", import.meta.url));
const baselinePath = fileURLToPath(new URL("./design-debt-baseline.json", import.meta.url));

const palette =
  /\b(?:bg|text|border|ring|from|via|to|divide|outline|fill|stroke|shadow|decoration|accent|caret)-(?:slate|zinc|gray|violet|purple|indigo|neutral|stone|red|amber|emerald|green|blue|sky|cyan|yellow|orange|rose|pink|teal|fuchsia|lime)-\d{2,3}\b/g;
const hex = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z-])/g;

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
    const text = readFileSync(file, "utf8");
    const count = (text.match(palette)?.length ?? 0) + (text.match(hex)?.length ?? 0);
    if (count > 0) result[relative(srcRoot, file).split(sep).join("/")] = count;
  }
  return Object.fromEntries(Object.entries(result).sort(([a], [b]) => a.localeCompare(b)));
}

describe("design debt ratchet", () => {
  it("does not add palette utilities or hex literals", () => {
    const current = measure();
    if (process.env.DSS_UPDATE_DEBT_BASELINE === "1") {
      writeFileSync(baselinePath, `${JSON.stringify(current, null, 2)}\n`);
      return;
    }
    expect(existsSync(baselinePath)).toBe(true);
    const baseline = JSON.parse(readFileSync(baselinePath, "utf8")) as Record<string, number>;
    const regressions = Object.entries(current)
      .filter(([file, count]) => count > (baseline[file] ?? 0))
      .map(([file, count]) => `${file}: ${count} > ${baseline[file] ?? 0}`);
    expect(regressions).toEqual([]);
  });
});
