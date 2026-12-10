import { cva } from "class-variance-authority";

/** Text roles of the approved hierarchy. Font family comes from the scope (Inter); colours are semantic tokens. */
export const typographyVariants = cva("", {
  variants: {
    role: {
      pageTitle: "font-heading text-2xl font-semibold text-foreground",
      sectionTitle: "font-heading text-lg font-semibold text-foreground",
      body: "text-sm text-foreground",
      secondary: "text-sm text-muted-foreground",
      metadata: "text-xs text-metadata",
      numeric: "text-2xl font-semibold text-foreground tabular-nums",
    },
  },
  defaultVariants: { role: "body" },
});
