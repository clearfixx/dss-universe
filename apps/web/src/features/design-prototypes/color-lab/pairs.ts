import { contrastRatio, grade, type Grade } from "./color-math";
import type { PaletteValues } from "./palettes";
import { resolveToken } from "./resolve";

export type PairKind = "text" | "large-text" | "nontext" | "decorative" | "surface";
export type Pair = Readonly<{ id: string; kind: PairKind; fg: string; bg: string; label: string }>;

/**
 * kind: text = body text (AA 4.5); nontext = needed to identify an interactive control or state (3:1, WCAG 1.4.11);
 * decorative = dividers/ring around content, reported but never a failure; surface = separation between two surfaces
 * (informative; surface hierarchy is deliberately subtle).
 */
export const PAIRS: readonly Pair[] = [
  { id: "t1", kind: "text", fg: "foreground", bg: "background", label: "Text on page" },
  { id: "t2", kind: "text", fg: "card-foreground", bg: "card", label: "Text on card" },
  { id: "t3", kind: "text", fg: "popover-foreground", bg: "popover", label: "Text on raised surface" },
  { id: "t4", kind: "text", fg: "foreground", bg: "dss-field", label: "Text in input" },
  { id: "t5", kind: "text", fg: "foreground", bg: "shell-surface", label: "Text on app shell (legacy token)" },
  { id: "t23", kind: "text", fg: "foreground", bg: "dss-surface-sidebar", label: "Text on sidebar" },
  { id: "t24", kind: "text", fg: "muted-foreground", bg: "dss-surface-sidebar", label: "Muted text on sidebar" },
  { id: "t25", kind: "text", fg: "foreground", bg: "dss-surface-navbar", label: "Text on navbar" },
  { id: "t26", kind: "text", fg: "muted-foreground", bg: "dss-surface-navbar", label: "Muted text on navbar" },
  { id: "t6", kind: "text", fg: "foreground", bg: "muted", label: "Text on hover row" },
  { id: "t7", kind: "text", fg: "dss-menu-active-foreground", bg: "dss-menu-active", label: "Text on selected row" },
  { id: "t8", kind: "text", fg: "muted-foreground", bg: "background", label: "Muted text on page" },
  { id: "t9", kind: "text", fg: "muted-foreground", bg: "card", label: "Muted text on card" },
  { id: "t10", kind: "text", fg: "muted-foreground", bg: "popover", label: "Muted text on raised" },
  { id: "t11", kind: "text", fg: "muted-foreground", bg: "dss-field", label: "Placeholder in input" },
  { id: "t12", kind: "text", fg: "muted-foreground", bg: "shell-surface", label: "Muted text on app shell" },
  { id: "t13", kind: "text", fg: "muted-foreground", bg: "muted", label: "Muted text on hover row" },
  { id: "t14", kind: "text", fg: "primary-foreground", bg: "primary", label: "Text on primary button" },
  { id: "t15", kind: "text", fg: "accent-foreground", bg: "accent", label: "Text on accent" },
  { id: "t16", kind: "text", fg: "secondary-foreground", bg: "secondary", label: "Text on secondary" },
  { id: "t17", kind: "text", fg: "dss-link", bg: "card", label: "Link on card" },
  { id: "t18", kind: "text", fg: "destructive-soft", bg: "card", label: "Error text on card" },
  { id: "t19", kind: "text", fg: "success-soft", bg: "card", label: "Success text on card" },
  { id: "t20", kind: "text", fg: "warning-soft", bg: "card", label: "Warning text on card" },
  { id: "t21", kind: "text", fg: "info-soft", bg: "card", label: "Info text on card" },
  { id: "t22", kind: "text", fg: "destructive-foreground", bg: "destructive", label: "Text on destructive" },
  { id: "t27", kind: "text", fg: "dss-text-metadata", bg: "card", label: "Metadata on card" },
  { id: "t28", kind: "text", fg: "dss-text-metadata", bg: "background", label: "Metadata on page" },
  { id: "t29", kind: "text", fg: "dss-text-metadata", bg: "dss-surface-sidebar", label: "Metadata on sidebar" },
  { id: "t30", kind: "text", fg: "foreground", bg: "dss-nav-active", label: "Active navigation item" },
  { id: "t31", kind: "text", fg: "dss-button-secondary-fg", bg: "card", label: "Secondary button on card" },
  { id: "n1", kind: "nontext", fg: "ring", bg: "background", label: "Focus ring on page" },
  { id: "n2", kind: "nontext", fg: "ring", bg: "card", label: "Focus ring on card" },
  { id: "n3", kind: "nontext", fg: "input", bg: "card", label: "Control border on card" },
  { id: "n4", kind: "nontext", fg: "dss-choice-outline", bg: "card", label: "Checkbox / radio outline" },
  { id: "n5", kind: "nontext", fg: "primary", bg: "card", label: "Primary control on card" },
  { id: "d1", kind: "decorative", fg: "border", bg: "card", label: "Divider on card" },
  { id: "d2", kind: "decorative", fg: "dss-card-outline", bg: "background", label: "Card outline on page" },
  { id: "s1", kind: "surface", fg: "card", bg: "background", label: "Card vs page" },
  { id: "s2", kind: "surface", fg: "shell-surface", bg: "background", label: "App shell (legacy) vs page" },
  { id: "s7", kind: "surface", fg: "dss-surface-sidebar", bg: "background", label: "Sidebar vs page" },
  { id: "s8", kind: "surface", fg: "dss-surface-navbar", bg: "background", label: "Navbar vs page" },
  { id: "s9", kind: "surface", fg: "card", bg: "dss-surface-navbar", label: "Card vs navbar" },
  { id: "s10", kind: "surface", fg: "dss-surface-navbar", bg: "dss-surface-sidebar", label: "Navbar vs sidebar" },
  { id: "s3", kind: "surface", fg: "dss-field", bg: "card", label: "Input vs card" },
  { id: "s4", kind: "surface", fg: "popover", bg: "card", label: "Raised vs card" },
  { id: "s5", kind: "surface", fg: "muted", bg: "card", label: "Hover vs card" },
  { id: "s6", kind: "surface", fg: "dss-menu-active", bg: "card", label: "Selected vs card" },
];

export type PairResult = Readonly<{ pair: Pair; grade: Grade | null; problem: boolean }>;

export function evaluatePairs(values: PaletteValues): PairResult[] {
  return PAIRS.map((pair) => {
    const fg = resolveToken(values, pair.fg);
    const bg = resolveToken(values, pair.bg);
    if (!fg || !bg) return { pair, grade: null, problem: true };
    // A translucent foreground is composited on the actual background surface; a translucent background on the page.
    const page = resolveToken(values, "background") ?? { r: 0, g: 0, b: 0, a: 1 };
    const result = grade(contrastRatio(fg, bg, page));
    const problem = pair.kind === "text" ? !result.aa : pair.kind === "nontext" ? !result.nonText : false;
    return { pair, grade: result, problem };
  });
}
