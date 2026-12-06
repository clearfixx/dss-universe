import { cva } from "class-variance-authority";

/**
 * Form field recipe: text input, textarea, native select and the Radix select
 * trigger. One place owns the field surface, outline, focus ring, invalid and
 * disabled states; React rendering, refs and class merging stay in the web
 * components (apps/web/src/components/ui).
 *
 * Package B, step 1: extraction only. Every control keeps exactly the classes
 * it had before (the parity spec in apps/web freezes them), so nothing changes
 * visually. Differences between controls are kept as explicit per-control
 * parts below; unifying them is a design decision, not part of this change.
 * Scope-specific sizing (Kanagawa control heights) still lives in globals.css.
 *
 * Classes are written as complete literals so Tailwind can discover them.
 */

/** Shared by every field: outline, surface and the invalid border. */
const surface = "border border-input bg-field outline-none aria-invalid:border-destructive";

/** Ring and border focus treatment of the text-like fields. */
const focusRing = "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

/** Invalid ring of the text-like fields. */
const invalidRing = "aria-invalid:ring-3 aria-invalid:ring-destructive/20";

/** Dark-mode surface of the text-like fields. */
const darkSurface = "dark:bg-field-dark";

/** Input and textarea only: typography, placeholder and dark-mode states. */
const textEntry =
  "text-base transition-colors placeholder:text-muted-foreground md:text-sm dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

export const fieldVariants = cva(surface, {
  variants: {
    control: {
      input: [
        "h-8 w-full min-w-0 rounded-lg px-2.5 py-1",
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50",
        focusRing,
        invalidRing,
        darkSurface,
        textEntry,
      ],
      textarea: [
        "flex field-sizing-content min-h-16 w-full rounded-lg px-2.5 py-2",
        "disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50",
        focusRing,
        invalidRing,
        darkSurface,
        textEntry,
      ],
      nativeSelect: [
        "h-8 min-w-0 rounded-lg px-2.5 text-sm text-foreground",
        "disabled:cursor-not-allowed disabled:opacity-50",
        focusRing,
        invalidRing,
        darkSurface,
      ],
      selectTrigger: [
        "flex h-9 min-w-0 items-center justify-between gap-2 rounded-md px-3 text-sm text-foreground",
        "focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
      ],
    },
  },
});
