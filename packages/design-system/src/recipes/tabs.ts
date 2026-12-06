/**
 * Tabs: classes of the list, trigger and content. The list is a field-surface
 * pill group; the active trigger uses the menu-active tokens. Radix wiring,
 * `data-slot` and class merging stay in apps/web/src/components/ui/tabs.tsx.
 */
export const tabsSlots = {
  list: "flex w-fit max-w-full flex-wrap gap-1 rounded-menu bg-field p-1",
  trigger:
    "rounded-md px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground data-[state=active]:bg-menu-active data-[state=active]:text-menu-active-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50",
  content: "mt-3 focus-visible:outline-2 focus-visible:outline-ring",
} as const;
