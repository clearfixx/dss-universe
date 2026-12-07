import { cva } from "class-variance-authority";

/**
 * Choice controls and label: native checkbox, radio, switch (an `appearance:none`
 * checkbox) and Label. The controls stay native inputs; the recipe owns the shared
 * focus, disabled and invalid treatment and reads the shared control contract for
 * dimensions (--dss-choice-size, --dss-switch-width/height/thumb), declared per
 * design scope in globals.css. Rendering, `data-slot`, `type`/`role` and class
 * merging stay in apps/web/src/components/ui/choice-fields.tsx.
 *
 * Checkbox and radio share one box and one invalid outline; the switch has its own
 * track and thumb and no invalid outline (it carries no validation state).
 */
const shared =
  "shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50";

const box = "size-(--dss-choice-size) accent-primary aria-invalid:outline-destructive";

const switchTrack =
  "relative h-(--dss-switch-height) w-(--dss-switch-width) cursor-pointer appearance-none rounded-full border border-input bg-muted transition-colors before:absolute before:top-[calc((var(--dss-switch-height)-var(--dss-switch-thumb)-2px)/2)] before:left-0.5 before:size-(--dss-switch-thumb) before:rounded-full before:bg-foreground before:transition-transform checked:border-primary checked:bg-primary checked:before:translate-x-[calc(var(--dss-switch-width)-var(--dss-switch-thumb)-6px)] motion-reduce:transition-none motion-reduce:before:transition-none forced-colors:appearance-auto";

export const choiceVariants = cva(shared, {
  variants: {
    control: {
      checkbox: box,
      radio: box,
      switch: switchTrack,
    },
  },
});

export const labelVariants = () => "text-sm font-medium text-foreground";
