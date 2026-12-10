/**
 * Semantic names for the existing CSS-first design scopes.
 * Values and cascade ownership remain in apps/web/src/app/globals.css.
 * This contract does not activate a theme or introduce a provider.
 */
export const semanticTokens = {
  color: {
    canvas: "--background",
    foreground: "--foreground",
    shell: "--shell-surface",
    shellDivider: "--shell-divider",
    card: "--card",
    cardForeground: "--card-foreground",
    cardOutline: "--dss-card-outline",
    cardFooter: "--dss-card-footer",
    overlay: "--popover",
    overlayForeground: "--popover-foreground",
    overlayOutline: "--dss-overlay-outline",
    dialogFooter: "--dss-dialog-footer",
    field: "--dss-field",
    fieldOutline: "--input",
    border: "--border",
    primary: "--primary",
    primaryForeground: "--primary-foreground",
    secondary: "--secondary",
    secondaryForeground: "--secondary-foreground",
    muted: "--muted",
    mutedForeground: "--muted-foreground",
    accent: "--accent",
    accentForeground: "--accent-foreground",
    link: "--dss-link",
    focus: "--ring",
    menuActive: "--dss-menu-active",
    menuActiveForeground: "--dss-menu-active-foreground",
    success: "--success",
    warning: "--warning",
    destructive: "--destructive",
    destructiveForeground: "--destructive-foreground",
    destructiveSoft: "--destructive-soft",
    successSoft: "--success-soft",
    warningSoft: "--warning-soft",
    infoSoft: "--info-soft",
    brandCyan: "--brand-cyan",
    surfaceSidebar: "--dss-surface-sidebar",
    surfaceNavbar: "--dss-surface-navbar",
    navActive: "--dss-nav-active",
    textMetadata: "--dss-text-metadata",
    scrollbar: "--dss-scrollbar",
    buttonSecondary: "--dss-button-secondary-bg",
    buttonSecondaryForeground: "--dss-button-secondary-fg",
    buttonSecondaryBorder: "--dss-button-secondary-border",
    buttonSecondaryHover: "--dss-button-secondary-hover",
  },
  typography: {
    bodyFont: "--dss-font-body",
    headingFont: "--dss-font-heading",
    display: "--dss-text-display",
    h1: "--dss-text-h1",
    h2: "--dss-text-h2",
    h3: "--dss-text-h3",
    h4: "--dss-text-h4",
    bodyLarge: "--dss-text-body-lg",
    body: "--dss-text-body",
    bodySmall: "--dss-text-body-sm",
    caption: "--dss-text-caption",
  },
  radius: {
    compact: "--dss-radius-xs",
    small: "--dss-radius-sm",
    medium: "--dss-radius-md",
    control: "--radius",
    card: "--dss-radius-card",
    menu: "--dss-radius-menu",
    badge: "--dss-radius-badge",
    large: "--dss-radius-large",
  },
  spacing: {
    unit: "--dss-space-unit",
  },
  /** Shared control size contract: heights, inline padding and choice dimensions per scope. */
  control: {
    xs: "--dss-control-xs",
    sm: "--dss-control-sm",
    md: "--dss-control-md",
    lg: "--dss-control-lg",
    paddingXs: "--dss-control-px-xs",
    paddingSm: "--dss-control-px-sm",
    paddingMd: "--dss-control-px-md",
    paddingLg: "--dss-control-px-lg",
    fieldPadding: "--dss-field-px",
    choiceSize: "--dss-choice-size",
    switchWidth: "--dss-switch-width",
    switchHeight: "--dss-switch-height",
    switchThumb: "--dss-switch-thumb",
  },
} as const satisfies Record<string, Record<string, `--${string}`>>;

/** Scope-independent properties declared on :root (portals render outside scopes). */
export const globalTokens = {
  layer: {
    raised: "--dss-layer-raised",
    overlay: "--dss-layer-overlay",
  },
} as const satisfies Record<string, Record<string, `--${string}`>>;

/** Existing Kanagawa-only variables; not guaranteed by the shared v1 scope. */
export const kanagawaExtensionTokens = {
  choiceOutline: "--dss-choice-outline",
} as const satisfies Record<string, `--${string}`>;

type TokenValues<T> = {
  [K in keyof T]: T[K] extends Record<string, string>
    ? T[K][keyof T[K]]
    : never;
}[keyof T];

/** Shared scoped CSS properties, not a second map of runtime values. */
export type SemanticToken = TokenValues<typeof semanticTokens>;
export type KanagawaExtensionToken =
  (typeof kanagawaExtensionTokens)[keyof typeof kanagawaExtensionTokens];
