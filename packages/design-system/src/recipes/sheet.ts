import { backdropVariants, surfaceVariants } from "./surface";

/**
 * Sheet: the edge-aligned panel. The fill, text and shadow come from the sheet
 * surface level; the geometry (position, size and directional border per side)
 * and the slide animations are sheet-specific and stay together here. Radix
 * wiring, the focus trap, `data-slot`/`data-side` and class merging stay in
 * apps/web/src/components/ui/sheet.tsx.
 */
export const sheetSlots = {
  overlay: backdropVariants({ motion: "fade" }),
  content: `${surfaceVariants({ level: "sheet" })} fixed z-(--dss-layer-overlay) flex flex-col gap-4 text-sm transition duration-200 ease-in-out data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm data-open:animate-in data-open:fade-in-0 data-[side=bottom]:data-open:slide-in-from-bottom-10 data-[side=left]:data-open:slide-in-from-left-10 data-[side=right]:data-open:slide-in-from-right-10 data-[side=top]:data-open:slide-in-from-top-10 data-closed:animate-out data-closed:fade-out-0 data-[side=bottom]:data-closed:slide-out-to-bottom-10 data-[side=left]:data-closed:slide-out-to-left-10 data-[side=right]:data-closed:slide-out-to-right-10 data-[side=top]:data-closed:slide-out-to-top-10`,
  header: "flex flex-col gap-0.5 p-4",
  footer: "mt-auto flex flex-col gap-2 p-4",
  title: "font-heading text-base font-medium text-foreground",
  description: "text-sm text-muted-foreground",
  close: "absolute top-3 right-3",
} as const;
