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
    },
  },
});
