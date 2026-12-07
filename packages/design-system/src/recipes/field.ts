import { cva } from "class-variance-authority";

/**
 * Form field recipe: text input, textarea, native select and the Radix select
 * trigger. One place owns the field surface, outline, focus ring, invalid and
 * disabled states; React rendering, refs and class merging stay in the web
 * components (apps/web/src/components/ui).
 *
 * Package B step 1 extracted the existing classes unchanged. Step 2 (owner
 * approved, 2026-12-06) unified the Radix select trigger with the other fields:
 * same height, radius, padding, focus ring, invalid ring and dark surface as
 * the native select and the input. The parity spec in apps/web freezes the
 * classes of every control. Height and inline padding come from the shared
 * control contract (--dss-control-md, --dss-field-px), declared per scope in
 * globals.css; Kanagawa keeps its own textarea box and state treatments there.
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

/** Native select and select trigger: size, shape, text and disabled state. */
const selectBox =
  "h-(--dss-control-md) min-w-0 rounded-lg px-(--dss-field-px) text-sm text-foreground disabled:cursor-not-allowed disabled:opacity-50";

/** Input and textarea only: typography, placeholder and dark-mode states. */
const textEntry =
  "text-base transition-colors placeholder:text-muted-foreground md:text-sm dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:aria-invalid:ring-destructive/40";

export const fieldVariants = cva(surface, {
  variants: {
    control: {
      input: [
        "h-(--dss-control-md) w-full min-w-0 rounded-lg px-(--dss-field-px) py-1",
        "file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground",
        "disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50",
        focusRing,
        invalidRing,
        darkSurface,
        textEntry,
      ],
      textarea: [
        "flex field-sizing-content min-h-16 w-full rounded-lg px-(--dss-field-px) py-2",
        "disabled:cursor-not-allowed disabled:bg-input/50 disabled:opacity-50",
        focusRing,
        invalidRing,
        darkSurface,
        textEntry,
      ],
      nativeSelect: [selectBox, focusRing, invalidRing, darkSurface],
      // Same box and states as the native select; only the layout differs
      // (a Radix trigger is a flex row with the chevron).
      selectTrigger: ["flex items-center justify-between gap-2", selectBox, focusRing, invalidRing, darkSurface],
    },
  },
});
