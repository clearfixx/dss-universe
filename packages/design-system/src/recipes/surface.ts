import { cva } from "class-variance-authority";

/**
 * Surfaces: the filled, rounded, outlined planes that content sits on. The
 * level picks the semantic tokens; spacing, sizing and animation stay with the
 * component. Classes are complete literals so Tailwind can discover them.
 *
 * - card: in-page content (Card). Tokens: card, card-outline.
 * - floating: menu-like overlays that attach to a trigger (Popover, Tooltip,
 *   Dropdown, Select list). Tokens: popover, overlay-outline, menu radius.
 * - modal: centred dialogs (Dialog, AlertDialog). Same overlay tokens, card
 *   radius, no shadow.
 * - sheet: edge-aligned panel (Sheet). Same fill and text as the other overlays
 *   but no radius and no ring (it touches the viewport edge and gets a
 *   directional border from the sheet recipe), with a large shadow.
 *
 * Backdrop: the dimmed, blurred layer behind Dialog, AlertDialog and Sheet.
 *
 * Package B, surfaces: extraction only; a component parity spec in apps/web
 * freezes the resulting classes of every consumer.
 */
export const surfaceVariants = cva("", {
  variants: {
    level: {
      card: "rounded-card bg-card text-card-foreground ring-1 ring-card-outline",
      floating: "rounded-menu bg-popover text-popover-foreground shadow-md ring-1 ring-overlay-outline",
      modal: "rounded-card bg-popover text-popover-foreground ring-1 ring-overlay-outline",
      sheet: "bg-popover bg-clip-padding text-popover-foreground shadow-lg",
    },
  },
});

export const backdropVariants = cva(
  "fixed inset-0 z-(--dss-layer-overlay) bg-black/10 supports-backdrop-filter:backdrop-blur-xs",
  {
    variants: {
      // AlertDialog has no presence animation; Dialog and Sheet fade.
      motion: {
        none: "",
        fade: "duration-100 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0",
      },
    },
    defaultVariants: { motion: "none" },
  },
);

/** Title and description of Dialog, AlertDialog and Sheet. */
export const overlaySlots = {
  title: "font-heading text-base leading-snug font-medium text-foreground",
  description: "text-sm text-muted-foreground",
} as const;
