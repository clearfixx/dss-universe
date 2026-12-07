/**
 * Accordion: classes of the item, trigger, content and the open indicator. Radix
 * wiring, `data-slot` and class merging stay in
 * apps/web/src/components/ui/accordion.tsx. The indicator rotates through the
 * trigger's `[&[data-state=open]>svg]:rotate-180`, so the two belong together.
 */
export const accordionSlots = {
  item: "border-b border-border last:border-b-0",
  trigger:
    "flex w-full items-center justify-between gap-3 rounded-md py-3 text-left text-sm font-medium hover:text-link focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 [&[data-state=open]>svg]:rotate-180",
  content: "pb-3 text-sm text-muted-foreground",
  indicator: "size-4 shrink-0 text-muted-foreground transition-transform",
} as const;
