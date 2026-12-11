/** Breadcrumbs and Pagination. Page buttons are the Button recipe; only the current-page mark lives here. */
export const breadcrumbSlots = {
  list: "flex min-w-0 flex-wrap items-center gap-1.5 text-sm text-muted-foreground",
  item: "flex min-w-0 items-center gap-1.5",
  link: "truncate rounded-sm hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
  page: "truncate font-medium text-foreground",
  separator: "size-3.5 shrink-0",
} as const;

export const paginationSlots = {
  root: "grid gap-3",
  row: "flex flex-wrap items-center gap-2",
  pages: "flex flex-wrap items-center gap-1",
  ellipsis: "px-1",
  current: "border-link bg-secondary text-link",
  jump: "ml-auto flex items-center gap-2 text-sm",
  manual: "flex items-center gap-1",
} as const;
