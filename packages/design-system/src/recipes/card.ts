import { surfaceVariants } from "./surface";

/**
 * Card: root and slot classes. The root is the card surface plus the layout
 * contract (spacing variable, footer and image handling); the slots keep the
 * spacing variable consistent. React rendering, `data-size` and class merging
 * stay in apps/web/src/components/ui/card.tsx.
 */
const rootLayout =
  "group/card flex flex-col gap-(--card-spacing) overflow-hidden py-(--card-spacing) text-sm [--card-spacing:--spacing(4)] has-data-[slot=card-footer]:pb-0 has-[>img:first-child]:pt-0 data-[size=sm]:[--card-spacing:--spacing(3)] data-[size=sm]:has-data-[slot=card-footer]:pb-0 *:[img:first-child]:rounded-t-card *:[img:last-child]:rounded-b-card";

export const cardVariants = () => `${surfaceVariants({ level: "card" })} ${rootLayout}`;

export const cardSlots = {
  header:
    "group/card-header @container/card-header grid auto-rows-min items-start gap-1 rounded-t-card px-(--card-spacing) has-data-[slot=card-action]:grid-cols-[1fr_auto] has-data-[slot=card-description]:grid-rows-[auto_auto] [.border-b]:pb-(--card-spacing)",
  title: "font-heading text-base leading-snug font-medium group-data-[size=sm]/card:text-sm",
  description: "text-sm text-muted-foreground",
  action: "col-start-2 row-span-2 row-start-1 self-start justify-self-end",
  content: "px-(--card-spacing)",
  footer: "flex items-center rounded-b-card border-t bg-card-footer p-(--card-spacing)",
} as const;
