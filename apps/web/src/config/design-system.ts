/**
 * @deprecated Historical configuration, not the active design token source.
 * Do not add consumers or migrate these literal values into the shared package.
 * Use semantic-tokens.ts for scoped property names and app/globals.css for
 * runtime values. Retained unchanged until branch-wide consumer verification
 * permits safe removal; this object is not a theme compatibility adapter.
 */
export const designSystem = {
  colors: {
    background: "#050816",
    card: "#111827",
    primary: "#22D3EE",
    secondary: "#7C3AED",
    success: "#22C55E",
    warning: "#F59E0B",
    danger: "#EF4444",
  },

  radius: {
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
  },

  animation: {
    fast: 150,
    normal: 250,
    slow: 400,
  },
};
