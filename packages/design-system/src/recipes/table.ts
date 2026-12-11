/**
 * Table: classes of the native table parts. Sorting, selection and pagination
 * stay with callers. React rendering, `scope` default, `data-slot` and class
 * merging stay in apps/web/src/components/ui/table.tsx.
 */
export const tableSlots = {
  container: "w-full overflow-x-auto",
  table: "w-full caption-bottom text-sm",
  header: "border-b border-border text-muted-foreground",
  body: "[&>tr:last-child]:border-b-0",
  footer: "border-t border-border bg-muted/30 font-medium",
  row: "border-b border-border transition-colors hover:bg-muted/50 data-[state=selected]:bg-secondary",
  head: "h-10 px-3 text-left align-middle text-xs font-medium",
  cell: "px-3 py-2 align-middle",
  caption: "mt-3 text-xs text-muted-foreground",
} as const;

/** The one row shown when a table has no data. */
export const tableEmptyCell = "px-3 py-8 text-center text-sm text-muted-foreground";
