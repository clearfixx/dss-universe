import { surfaceVariants } from "./surface";

/**
 * Menu: classes of the dropdown menu parts. Content and sub-content are the
 * floating surface plus the layout and animation contract; the item parts
 * share the menu-active tokens. Radix wiring, `data-slot` and class merging
 * stay in apps/web/src/components/ui/dropdown-menu.tsx. The Select item is its own slot
 * (selectItem): same menu-active tokens, own row geometry.
 */
const floating = surfaceVariants({ level: "floating" });

export const menuSlots = {
  content: `${floating} z-(--dss-layer-overlay) max-h-(--radix-dropdown-menu-content-available-height) w-(--radix-dropdown-menu-trigger-width) min-w-32 origin-(--radix-dropdown-menu-content-transform-origin) overflow-x-hidden overflow-y-auto p-1 duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-[state=closed]:overflow-hidden data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95`,
  subContent: `${floating} z-(--dss-layer-overlay) min-w-[96px] origin-(--radix-dropdown-menu-content-transform-origin) overflow-hidden p-1 shadow-lg duration-100 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95`,
  contextContent: `${floating} z-(--dss-layer-overlay) max-h-(--radix-context-menu-content-available-height) min-w-40 origin-(--radix-context-menu-content-transform-origin) overflow-x-hidden overflow-y-auto p-1`,
  item:
    "group/dropdown-menu-item relative flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground not-data-[variant=destructive]:focus:**:text-menu-active-foreground data-inset:pl-7 data-[variant=destructive]:text-destructive-soft data-[variant=destructive]:focus:bg-destructive/10 data-[variant=destructive]:focus:text-destructive-soft dark:data-[variant=destructive]:focus:bg-destructive/20 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 data-[variant=destructive]:*:[svg]:text-destructive-soft",
  selectableItem:
    "relative flex cursor-default items-center gap-1.5 rounded-md py-1 pr-8 pl-1.5 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground focus:**:text-menu-active-foreground data-inset:pl-7 data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  indicator:
    "pointer-events-none absolute right-2 flex items-center justify-center",
  label: "px-1.5 py-1 text-xs font-medium text-muted-foreground data-inset:pl-7",
  separator: "-mx-1 my-1 h-px bg-border",
  shortcut:
    "ml-auto text-xs tracking-widest text-muted-foreground group-focus/dropdown-menu-item:text-menu-active-foreground",
  // Select list row: taller and wider than a dropdown row, with its own check position.
  selectItem:
    "relative flex min-h-9 cursor-default items-center gap-2 rounded-md py-2 pr-9 pl-3 text-sm outline-none select-none data-highlighted:bg-menu-active data-highlighted:text-menu-active-foreground data-disabled:opacity-50",
  selectIndicator: "absolute right-3",
  subTrigger:
    "flex cursor-default items-center gap-1.5 rounded-md px-1.5 py-1 text-sm outline-hidden select-none focus:bg-menu-active focus:text-menu-active-foreground not-data-[variant=destructive]:focus:**:text-menu-active-foreground data-inset:pl-7 data-open:bg-menu-active data-open:text-menu-active-foreground [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
} as const;
