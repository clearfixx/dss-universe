/**
 * Pure helpers for the design-debt ratchet (see design-debt-ratchet.spec.ts and
 * docs/design/DESIGN_SYSTEM.md, "Colour ratchet"). The ratchet is a way to
 * reduce design debt step by step, not a static CSS analyser: unapproved
 * palette utilities and colour literals may only decrease per file.
 */
export type DebtMap = Readonly<Record<string, number>>;

/** Repository-relative source roots under the ratchet. */
export const DEBT_ROOTS = ["apps/web/src", "packages/design-system/src"] as const;

/** Scanned file types. */
export const DEBT_EXTENSIONS = [".ts", ".tsx", ".css"] as const;

// Colour families and shades of the installed Tailwind CSS v4 theme
// (node_modules/tailwindcss/theme.css, v4.3.x). White and black are not
// palette steps and stay allowed (e.g. bg-black/10 backdrops).
const COLORS =
  "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe";
const SHADES = "50|100|200|300|400|500|600|700|800|900|950";

// Utilities that take a colour. Directional and logical borders (-x -y -s -e
// -t -r -b -l), ring offsets, inset rings and shadows included. Order does not
// matter: the colour family must follow immediately, so width/style utilities
// such as border-x-2, ring-offset-2 or divide-y never match.
const PREFIXES = [
  "bg",
  "text",
  "text-shadow",
  "border",
  "border-[xystrbel]",
  "divide",
  "ring",
  "ring-offset",
  "inset-ring",
  "outline",
  "fill",
  "stroke",
  "shadow",
  "inset-shadow",
  "drop-shadow",
  "decoration",
  "accent",
  "caret",
  "from",
  "via",
  "to",
].join("|");

// Preceded by a variant separator, bracket, quote, space or start; a hyphen or
// word character before the prefix means a different class name.
const PALETTE = new RegExp(
  `(?<![A-Za-z0-9_-])(?:${PREFIXES})-(?:${COLORS})-(?:${SHADES})(?![A-Za-z0-9_-])`,
  "g",
);

// Hex colours with 3, 4, 6 or 8 digits, including arbitrary Tailwind values.
// Known false positive: short words that happen to be valid hex (for example an
// anchor named like a colour) are counted and recorded in the baseline.
const HEX = /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{4}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g;

/** Number of palette utilities and hex literals in one source text. */
export function countDebt(text: string): number {
  return (text.match(PALETTE)?.length ?? 0) + (text.match(HEX)?.length ?? 0);
}

/**
 * Files that never count. Each exclusion is deliberate:
 * - tests and their fixtures assert colour behaviour and may contain literals;
 * - declaration files carry no styling;
 * - globals.css is the runtime token source, where literal colours are the
 *   legitimate definitions (the contract test in semantic-tokens.spec.ts
 *   guards its structure).
 * Whole directories are never excluded.
 */
export function isDebtSource(relativePath: string): boolean {
  const name = relativePath.split("/").pop() ?? relativePath;
  if (!DEBT_EXTENSIONS.some((extension) => name.endsWith(extension))) return false;
  if (name.endsWith(".d.ts")) return false;
  if (/\.(spec|test)\.(ts|tsx)$/.test(name)) return false;
  if (relativePath === "apps/web/src/app/globals.css") return false;
  return true;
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
