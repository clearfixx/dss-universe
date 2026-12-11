/**
 * Colour Lab token registry and the four built-in palettes.
 *
 * Preset D is the approved Kanagawa Violet Elevation v1.0 and equals `[data-dss-design="kanagawa"]` in globals.css (a
 * spec test compares them). Preset A is the Kanagawa that preceded it, kept for history. It was copied from `[data-dss-design="kanagawa"]` in apps/web/src/app/globals.css. Preset B is read from the owner's HTML Preview 03; tokens the HTML has no equivalent for are inherited from A
 * and listed in `INHERITED_FROM_A` instead of being passed off as original. Preset C is the owner's starting hypothesis.
 */

import data from "./palettes.json";

export const TOKEN_GROUPS = [
  { id: "surfaces", label: "Surfaces" },
  { id: "typography", label: "Typography" },
  { id: "borders", label: "Borders and separators" },
  { id: "primary", label: "Primary and accent" },
  { id: "states", label: "Interactive states" },
  { id: "forms", label: "Form controls" },
  { id: "semantic", label: "Semantic colors" },
  { id: "overlays", label: "Overlays" },
  { id: "focus", label: "Focus indicators" },
] as const;
export type TokenGroupId = (typeof TOKEN_GROUPS)[number]["id"];

export type TokenDef = Readonly<{ id: string; group: TokenGroupId; label: string; description: string }>;

export const TOKENS: readonly TokenDef[] = [
  { id: "background", group: "surfaces", label: "Page background", description: "Canvas behind every surface." },
  { id: "dss-surface-sidebar", group: "surfaces", label: "Sidebar", description: "Sidebar and rail surface. Independent of Navbar; falls back to App shell." },
  { id: "dss-surface-navbar", group: "surfaces", label: "Navbar", description: "Top navigation bar surface. Independent of Sidebar; falls back to Card." },
  { id: "shell-surface", group: "surfaces", label: "App shell (legacy)", description: "Original single shell surface (Kanagawa extension). Production shell still reads it; Sidebar falls back to it." },
  { id: "card", group: "surfaces", label: "Card", description: "In-page content surface (Card, Panel)." },
  { id: "dss-nav-active", group: "states", label: "Active navigation", description: "Quiet surface of the current Navbar / Sidebar item." },
  { id: "dss-text-metadata", group: "typography", label: "Metadata text", description: "Counts, dates and other metadata, one step below muted text." },
  { id: "dss-button-secondary-bg", group: "primary", label: "Secondary button surface", description: "Fill of the secondary button (transparent in Violet Elevation)." },
  { id: "dss-button-secondary-fg", group: "primary", label: "Secondary button text", description: "Text of the secondary button." },
  { id: "dss-button-secondary-border", group: "borders", label: "Secondary button border", description: "Thin border of the secondary button." },
  { id: "dss-scrollbar", group: "borders", label: "Scrollbar thumb", description: "Thin scrollbar thumb." },
  { id: "popover", group: "surfaces", label: "Raised / popover", description: "Menus, popovers, dialogs: the highest surface." },
  { id: "secondary", group: "surfaces", label: "Secondary", description: "Secondary buttons and chips." },
  { id: "muted", group: "surfaces", label: "Muted / hover", description: "Hover rows, tiles, tab lists." },
  { id: "foreground", group: "typography", label: "Foreground", description: "Primary text." },
  { id: "muted-foreground", group: "typography", label: "Muted foreground", description: "Secondary text, captions, placeholders." },
  { id: "card-foreground", group: "typography", label: "Card foreground", description: "Text on cards." },
  { id: "popover-foreground", group: "typography", label: "Popover foreground", description: "Text on raised surfaces." },
  { id: "secondary-foreground", group: "typography", label: "Secondary foreground", description: "Text on secondary surfaces." },
  { id: "dss-link", group: "typography", label: "Link", description: "Link colour." },
  { id: "border", group: "borders", label: "Border", description: "Decorative dividers and separators." },
  { id: "dss-card-outline", group: "borders", label: "Card outline", description: "Card ring (decorative)." },
  { id: "primary", group: "primary", label: "Primary", description: "Brand action colour." },
  { id: "primary-foreground", group: "primary", label: "Primary foreground", description: "Text/icons on primary." },
  { id: "accent", group: "primary", label: "Accent", description: "Accent hover and highlights." },
  { id: "accent-foreground", group: "primary", label: "Accent foreground", description: "Text on accent." },
  { id: "dss-menu-active", group: "states", label: "Selected / active row", description: "Active menu item, selected navigation." },
  { id: "dss-menu-active-foreground", group: "states", label: "Selected foreground", description: "Text on the selected row." },
  { id: "dss-field", group: "forms", label: "Field surface", description: "Input, Textarea and Select background." },
  { id: "input", group: "forms", label: "Input border", description: "Border of form controls (identifies the control)." },
  { id: "dss-choice-outline", group: "forms", label: "Choice outline", description: "Checkbox / radio / switch outline." },
  { id: "destructive", group: "semantic", label: "Destructive", description: "Errors and destructive actions." },
  { id: "destructive-foreground", group: "semantic", label: "Destructive foreground", description: "Text on destructive." },
  { id: "destructive-soft", group: "semantic", label: "Destructive soft", description: "Error text on dark surfaces." },
  { id: "success", group: "semantic", label: "Success", description: "Success indicators." },
  { id: "success-soft", group: "semantic", label: "Success soft", description: "Success text on dark surfaces." },
  { id: "warning", group: "semantic", label: "Warning", description: "Warnings and highlights." },
  { id: "warning-soft", group: "semantic", label: "Warning soft", description: "Warning text on dark surfaces." },
  { id: "info-soft", group: "semantic", label: "Info soft", description: "Information text on dark surfaces." },
  { id: "brand-cyan", group: "semantic", label: "Brand cyan", description: "Secondary brand accent." },
  { id: "dss-dialog-footer", group: "overlays", label: "Dialog footer", description: "Dialog footer band." },
  { id: "ring", group: "focus", label: "Focus ring", description: "Focus-visible indicator." },
];

export const TOKEN_IDS: ReadonlySet<string> = new Set(TOKENS.map((token) => token.id));

/** A token value is a hex colour or a reference to another token, `var(--id)`. */
export type PaletteValues = Readonly<Record<string, string>>;

const REFERENCE = /^var\(--([a-z0-9-]+)\)$/;
export function referenceOf(value: string): string | null {
  const match = REFERENCE.exec(value);
  return match && TOKEN_IDS.has(match[1]!) ? match[1]! : null;
}

// Palette data lives in palettes.json: colour values are data, not UI styling, so the design-debt ratchet (which scans
// ts/tsx/css for literal colours) rightly does not treat them as hard-coded component colours.
export const KANAGAWA_CURRENT: PaletteValues = data["kanagawa-current"];

/** Tokens the HTML Preview has no equivalent for: taken from preset A, not original. */
export const INHERITED_FROM_A: readonly string[] = [
  "destructive", "destructive-foreground", "destructive-soft", "success-soft", "warning-soft", "info-soft", "brand-cyan", "dss-choice-outline",
];

export const HTML_ORIGINAL: PaletteValues = data["html-original"];

export const KANAGAWA_REFINED: PaletteValues = data["kanagawa-refined"];

/**
 * Preset D: Kanagawa Violet Elevation v1.0, the final palette of the Kanagawa design scope. The four surfaces are the
 * approved hsl() colours converted to hex; a spec test compares the preset with globals.css.
 */
export const KANAGAWA_VIOLET_ELEVATION: PaletteValues = data["kanagawa-violet-elevation"];

export type Palette = Readonly<{ id: string; name: string; builtin: boolean; values: PaletteValues }>;

export const BUILTIN_PALETTES: readonly Palette[] = [
  { id: "kanagawa-current", name: "A — Kanagawa before v1.0", builtin: true, values: KANAGAWA_CURRENT },
  { id: "html-original", name: "B — HTML Original", builtin: true, values: HTML_ORIGINAL },
  { id: "kanagawa-refined", name: "C — Kanagawa Refined", builtin: true, values: KANAGAWA_REFINED },
  { id: "kanagawa-violet-elevation", name: "D — Kanagawa Violet Elevation v1.0", builtin: true, values: KANAGAWA_VIOLET_ELEVATION },
];

/** Inline style that applies a palette to one subtree. Custom properties only: typography is never touched. */
export function paletteStyle(values: PaletteValues): Record<string, string> {
  const style: Record<string, string> = {};
  for (const token of TOKENS) style[`--${token.id}`] = values[token.id] ?? KANAGAWA_CURRENT[token.id]!;
  return style;
}
