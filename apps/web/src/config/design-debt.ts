/**
 * Pure helpers for the design-debt ratchet (see design-debt-ratchet.spec.ts).
 * Unapproved palette utilities and hex literals may only decrease.
 */
export type DebtMap = Readonly<Record<string, number>>;

const PALETTE =
  /\b(?:bg|text|border|ring|from|via|to|divide|outline|fill|stroke|shadow|decoration|accent|caret)-(?:slate|zinc|gray|violet|purple|indigo|neutral|stone|red|amber|emerald|green|blue|sky|cyan|yellow|orange|rose|pink|teal|fuchsia|lime)-\d{2,3}\b/g;
const HEX = /#[0-9a-fA-F]{6}\b|#[0-9a-fA-F]{3}\b(?![0-9a-zA-Z-])/g;

/** Number of palette utilities and hex literals in one source text. */
export function countDebt(text: string): number {
  return (text.match(PALETTE)?.length ?? 0) + (text.match(HEX)?.length ?? 0);
}

/** Files whose debt exceeds the baseline; files missing from it start at 0. */
export function findRegressions(current: DebtMap, baseline: DebtMap): string[] {
  return Object.entries(current)
    .filter(([file, count]) => count > (baseline[file] ?? 0))
    .map(([file, count]) => `${file}: ${count} > ${baseline[file] ?? 0}`);
}

/** The baseline is rewritten only on an explicit opt-in. */
export function shouldUpdateBaseline(env: Readonly<Record<string, string | undefined>>): boolean {
  return env.DSS_UPDATE_DEBT_BASELINE === "1";
}
