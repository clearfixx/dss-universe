/** Reference of the shared components shown in the UI Kit. */
export type CatalogEntry = { name: string; group: string; purpose: string; usage: string; limits?: string };

export const CATALOG: readonly CatalogEntry[] = [
  {"name":"Button","group":"Actions","purpose":"Primary and secondary actions.","usage":"<Button variant=\"secondary\" loading={saving}>Save</Button>","limits":"asChild links get no spinner."},
  {"name":"IconButton","group":"Actions","purpose":"Icon-only action with a required accessible name.","usage":"<IconButton aria-label=\"Edit\"><Pencil /></IconButton>"},
  {"name":"Input / Textarea","group":"Forms","purpose":"Text entry, read-only and invalid states.","usage":"<Input aria-invalid readOnly />","limits":"Control border is below 3:1 on a card."},
  {"name":"Field","group":"Forms","purpose":"Label, hint and error wired to one control.","usage":"<Field label=\"Name\" error={error}><Input /></Field>","limits":"One control per Field."},
  {"name":"Select / NativeSelect","group":"Forms","purpose":"Choose one value from a list.","usage":"<Select><SelectTrigger /><SelectContent /></Select>"},
  {"name":"Checkbox","group":"Forms","purpose":"Independent choice, including indeterminate.","usage":"<Checkbox indeterminate={some} />"},
  {"name":"RadioGroup","group":"Forms","purpose":"One of several native choices.","usage":"<RadioGroup legend=\"Delivery\" name=\"d\" options={options} />"},
  {"name":"Switch","group":"Forms","purpose":"Immediate on/off setting.","usage":"<Switch name=\"digest\" />"},
  {"name":"Label","group":"Forms","purpose":"Visible name of a control.","usage":"<Label htmlFor=\"id\">Name</Label>"},
  {"name":"Card","group":"Data","purpose":"Group related content; not every item needs one.","usage":"<Card><CardHeader /><CardContent /></Card>"},
  {"name":"Badge / Tag","group":"Data","purpose":"Status chip and removable label.","usage":"<Badge variant=\"success\">Ready</Badge>","limits":"Text must carry the meaning, not colour."},
  {"name":"Avatar / AvatarGroup","group":"Data","purpose":"People, single or stacked.","usage":"<AvatarGroup members={members} />"},
  {"name":"Table","group":"Data","purpose":"Rows and columns with an empty row.","usage":"<TableEmpty colSpan={3}>Nothing yet</TableEmpty>","limits":"Sorting and selection belong to the caller."},
  {"name":"Separator / Accordion","group":"Data","purpose":"Divide or fold content.","usage":"<Accordion type=\"single\" collapsible />"},
  {"name":"Tabs","group":"Navigation","purpose":"Switch views of one object.","usage":"<Tabs defaultValue=\"a\"><TabsList /></Tabs>"},
  {"name":"Breadcrumbs","group":"Navigation","purpose":"Path to the current page.","usage":"<Breadcrumbs items={items} />","limits":"The shell keeps its own until DF-03."},
  {"name":"Pagination","group":"Navigation","purpose":"Page buttons, selector, manual entry, load more.","usage":"<Pagination mode=\"PAGES\" totalPages={9} activePages={[1]} />","limits":"Labels are Ukrainian."},
  {"name":"DropdownMenu / ContextMenu","group":"Overlays","purpose":"Actions of one trigger or one object.","usage":"<ContextMenu><ContextMenuTrigger /></ContextMenu>","limits":"ContextMenu actions need another visible path."},
  {"name":"Dialog / AlertDialog / Sheet","group":"Overlays","purpose":"Modal task, confirmation, side panel.","usage":"<Dialog><DialogContent><DialogTitle /></DialogContent></Dialog>","limits":"Nested layers share one z-index; DOM order decides."},
  {"name":"Popover / Tooltip","group":"Overlays","purpose":"Extra controls or a short hint.","usage":"<TooltipContent>Hint</TooltipContent>","limits":"Tooltip is not available to touch users."},
  {"name":"Alert / Toast","group":"Feedback","purpose":"Persistent notice and dismissible message.","usage":"<Alert variant=\"warning\" icon />","limits":"Toast has no queue or global placement."},
  {"name":"Skeleton / Loader / Progress","group":"Feedback","purpose":"Waiting and progress.","usage":"<Loader label=\"Loading\" />"},
  {"name":"EmptyState / ErrorState","group":"Feedback","purpose":"Nothing to show, or something failed with a way to retry.","usage":"<ErrorState><Button>Retry</Button></ErrorState>"},
];
