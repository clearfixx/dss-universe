"use client";

/**
 * Live Preview content: real DSS components (apps/web/src/components/ui/*) and the Community Hub prototype blocks.
 * It never styles components itself; colours come only from the palette variables on the wrapping element.
 */
import { useRef, useState, type ReactNode } from "react";
import { Bell, Check, ChevronDown, Info } from "lucide-react";

import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogTitle, AlertDialogTrigger } from "@/components/ui/alert-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { AvatarGroup } from "@/components/ui/avatar-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox, Label, NativeSelect, Radio, Switch } from "@/components/ui/choice-fields";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Alert, AlertDescription, AlertTitle, EmptyState, EmptyStateDescription, EmptyStateTitle, ErrorState, Skeleton, Spinner } from "@/components/ui/feedback";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Tag } from "@/components/ui/tag";
import { Textarea } from "@/components/ui/textarea";
import { Toast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

import { Breadcrumbs, Navbar, SidebarNav, Toolbar, type ShellActions } from "../community-hub-hero/app-shell-context";
import { activityItems, categories, getScenario } from "../community-hub-hero/fixtures";
import { ActivityCard, CategoryGrid, ModerationQueue, RankingCard } from "../community-hub-hero/hub-content";
import { CommunityPulse, WhoOnlineCard } from "../community-hub-hero/online-widgets";
import { presenceFor } from "../community-hub-hero/presence-model";
import { WelcomeBanner } from "../community-hub-hero/welcome-banner";

export const FORCED_STATES = ["default", "hover", "active", "selected", "focus-visible", "disabled", "loading", "error", "success"] as const;
export type ForcedState = (typeof FORCED_STATES)[number];

const noop = () => undefined;
const actions: ShellActions = { selectModule: noop, demo: noop, create: noop, goto: noop };

function Block({ title, note, children, className }: { title: string; note?: string; children: ReactNode; className?: string }) {
  return (
    <Card data-testid="lab-block">
      <CardHeader><CardTitle>{title}</CardTitle>{note && <p className="text-xs text-muted-foreground">{note}</p>}</CardHeader>
      <CardContent className={cn("flex flex-col gap-4", className)}>{children}</CardContent>
    </Card>
  );
}

const FORCE: Record<ForcedState, string> = {
  default: "", hover: "bg-muted text-foreground", active: "bg-menu-active text-menu-active-foreground", selected: "bg-menu-active text-menu-active-foreground",
  "focus-visible": "ring-3 ring-ring/50 outline-none", disabled: "", loading: "", error: "", success: "",
};

/** One column of the forced-state matrix: the same real components, one state. */
export function StateColumn({ state }: { state: ForcedState }) {
  const disabled = state === "disabled";
  const invalid = state === "error";
  const force = FORCE[state];
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-card bg-card p-3 ring-1 ring-card-outline" data-testid="lab-state" data-state={state}>
      <h4 className="text-xs font-medium tracking-wider text-muted-foreground uppercase">{state}</h4>
      <Button className={force} disabled={disabled}>{state === "loading" && <Spinner />}Primary</Button>
      <Button variant="secondary" className={force} disabled={disabled}>Secondary</Button>
      <Button variant="outline" className={force} disabled={disabled}>Outline</Button>
      <Button variant="ghost" className={force} disabled={disabled}>Ghost</Button>
      <Input aria-label={`Input ${state}`} className={cn(force, state === "success" && "border-success")} defaultValue={state === "error" ? "bad value" : ""} placeholder="Placeholder" disabled={disabled} aria-invalid={invalid || undefined} />
      <label className="flex items-center gap-2 text-sm"><Checkbox defaultChecked={state === "selected"} disabled={disabled} className={force} aria-invalid={invalid || undefined} />Checkbox</label>
      <div role="presentation" className={cn("rounded-md px-2.5 py-2 text-sm text-muted-foreground", force)}>Navigation row</div>
      <Table><TableBody><TableRow className={force} data-state={state === "selected" ? "selected" : undefined}><TableCell>Table row</TableCell><TableCell className="text-right">42</TableCell></TableRow></TableBody></Table>
      {state === "success" && <Badge variant="success"><Check />Saved</Badge>}
      {invalid && <Badge variant="destructive">Error</Badge>}
    </div>
  );
}

export function StatesMatrix() {
  return (
    <section aria-label="Interactive states" className="flex flex-col gap-3">
      <p className="text-xs text-muted-foreground">Forced states reuse the tokens the components use for the real pseudo-state (hover = muted, selected = menu-active, focus = ring). They approximate the real states for side-by-side comparison; hover or tab onto any control to see the genuine one.</p>
      <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(150px,1fr))]">{FORCED_STATES.map((state) => <StateColumn key={state} state={state} />)}</div>
    </section>
  );
}

function Shell() {
  const search = useRef<HTMLInputElement>(null);
  const viewer = getScenario("default").viewer;
  return (
    <Block title="App Shell" note="Navbar, Sidebar, NavRail, Breadcrumbs, Toolbar (Community Hub prototype components; not yet shared DS components).">
      <div className="overflow-hidden rounded-card ring-1 ring-card-outline">
        <Navbar viewer={viewer} activeModule="community-hub" actions={actions} searchOpen={false} onSearchToggle={noop} search="" onSearch={noop} searchRef={search} renderSidebar={() => null} />
        <div className="flex">
          <aside className="hidden w-[230px] shrink-0 bg-shell-surface p-3 md:block"><SidebarNav viewer={viewer} moduleId="community-hub" rail={false} counts={{ unread: "24", online: 357, moderation: 4 }} activeItem="overview" openSections={{}} onToggleSection={noop} actions={actions} /></aside>
          <aside className="hidden w-16 shrink-0 bg-shell-surface py-3 max-md:block"><SidebarNav viewer={viewer} moduleId="community-hub" rail counts={{ unread: "24", online: 357, moderation: 4 }} activeItem="overview" openSections={{}} onToggleSection={noop} actions={actions} /></aside>
          <div className="flex min-w-0 flex-1 items-center gap-2 p-4"><Breadcrumbs trail={["DSS Universe", "Community Hub"]} /><span className="flex-1" /><Toolbar viewer={viewer} actions={actions} /></div>
        </div>
      </div>
    </Block>
  );
}

function Actions() {
  return (
    <Block title="Actions" note="No ContextMenu primitive exists in the DS yet (gap); DropdownMenu shown.">
      <div className="flex flex-wrap items-center gap-2">
        <Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="outline">Outline</Button><Button variant="ghost">Ghost</Button>
        <Button variant="destructive">Destructive</Button><Button variant="link">Link</Button><Button disabled>Disabled</Button>
        <Button size="icon" variant="outline" aria-label="Notifications"><Bell /></Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline">Menu<ChevronDown /></Button></DropdownMenuTrigger>
          <DropdownMenuContent><DropdownMenuItem>Profile</DropdownMenuItem><DropdownMenuItem>Settings</DropdownMenuItem><DropdownMenuSeparator /><DropdownMenuItem>Sign out</DropdownMenuItem></DropdownMenuContent>
        </DropdownMenu>
      </div>
    </Block>
  );
}

function Forms() {
  const [value, setValue] = useState("a");
  return (
    <Block title="Form controls">
      <div className="grid gap-4 md:grid-cols-2">
        <div className="flex flex-col gap-1.5"><Label htmlFor="lab-input">Input</Label><Input id="lab-input" placeholder="Placeholder" /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="lab-invalid">Invalid input</Label><Input id="lab-invalid" aria-invalid defaultValue="Wrong" /></div>
        <div className="flex flex-col gap-1.5"><Label htmlFor="lab-ta">Textarea</Label><Textarea id="lab-ta" placeholder="Write something" /></div>
        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5"><Label htmlFor="lab-select">Select</Label>
            <Select defaultValue="one"><SelectTrigger id="lab-select"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="one">One</SelectItem><SelectItem value="two">Two</SelectItem></SelectContent></Select></div>
          <div className="flex flex-col gap-1.5"><Label htmlFor="lab-native">Native select</Label><NativeSelect id="lab-native"><option>One</option><option>Two</option></NativeSelect></div>
        </div>
        <div className="flex flex-wrap items-center gap-4">
          <label className="flex items-center gap-2 text-sm"><Checkbox defaultChecked />Checked</label>
          <label className="flex items-center gap-2 text-sm"><Checkbox />Unchecked</label>
          <label className="flex items-center gap-2 text-sm"><Radio name="lab-radio" checked={value === "a"} onChange={() => setValue("a")} />A</label>
          <label className="flex items-center gap-2 text-sm"><Radio name="lab-radio" checked={value === "b"} onChange={() => setValue("b")} />B</label>
          <label className="flex items-center gap-2 text-sm"><Switch defaultChecked />Switch</label>
        </div>
      </div>
    </Block>
  );
}

function Data() {
  return (
    <Block title="Data and navigation">
      <Tabs defaultValue="one"><TabsList><TabsTrigger value="one">Overview</TabsTrigger><TabsTrigger value="two">Activity</TabsTrigger><TabsTrigger value="three">Settings</TabsTrigger></TabsList><TabsContent value="one" className="pt-3 text-sm text-muted-foreground">Tab content on a card.</TabsContent></Tabs>
      <Table>
        <TableHeader><TableRow><TableHead>Name</TableHead><TableHead>Role</TableHead><TableHead className="text-right">Posts</TableHead></TableRow></TableHeader>
        <TableBody>
          {[["Олена", "Member", "482"], ["Ігор", "Moderator", "365"], ["Марта", "Member", "211"]].map(([name, role, posts], index) => (
            <TableRow key={name} data-state={index === 1 ? "selected" : undefined}><TableCell>{name}</TableCell><TableCell>{role}</TableCell><TableCell className="text-right tabular-nums">{posts}</TableCell></TableRow>
          ))}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center gap-2">
        <Badge>Default</Badge><Badge variant="secondary">Secondary</Badge><Badge variant="success">Success</Badge><Badge variant="warning">Warning</Badge><Badge variant="info">Info</Badge><Badge variant="destructive">Destructive</Badge><Badge variant="outline">Outline</Badge>
        <Tag>Tag</Tag><Tag onRemove={noop} removeLabel="Remove">Removable</Tag>
        <Avatar><AvatarFallback>DA</AvatarFallback></Avatar>
        <AvatarGroup surface="card" max={3} members={[{ id: "1", name: "Олена Коваль" }, { id: "2", name: "Ігор Шевчук" }, { id: "3", name: "Марта Бойко" }, { id: "4", name: "Daniel Frost" }, { id: "5", name: "Anna Lee" }]} />
      </div>
      <p className="text-xs text-muted-foreground">Pagination is not a shared DS component yet (gap).</p>
      <Accordion type="single" collapsible><AccordionItem value="a"><AccordionTrigger>Accordion item</AccordionTrigger><AccordionContent>Accordion content.</AccordionContent></AccordionItem></Accordion>
      <Separator />
    </Block>
  );
}

function Overlays() {
  return (
    <Block title="Overlays" note="Portalled overlays take the palette of the pane last used; in Compare this is not an exact side-by-side.">
      <TooltipProvider>
        <div className="flex flex-wrap gap-2">
          <Dialog><DialogTrigger asChild><Button variant="outline">Dialog</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>Dialog</DialogTitle><DialogDescription>Raised surface on an overlay.</DialogDescription></DialogHeader><Input aria-label="Dialog input" placeholder="Input in dialog" /></DialogContent></Dialog>
          <AlertDialog><AlertDialogTrigger asChild><Button variant="destructive">Alert dialog</Button></AlertDialogTrigger><AlertDialogContent><AlertDialogTitle>Delete?</AlertDialogTitle><AlertDialogDescription>This is a preview only.</AlertDialogDescription><div className="flex justify-end gap-2"><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction>Confirm</AlertDialogAction></div></AlertDialogContent></AlertDialog>
          <Sheet><SheetTrigger asChild><Button variant="outline">Sheet</Button></SheetTrigger><SheetContent><SheetHeader><SheetTitle>Sheet</SheetTitle><SheetDescription>Side panel.</SheetDescription></SheetHeader></SheetContent></Sheet>
          <Popover><PopoverTrigger asChild><Button variant="outline">Popover</Button></PopoverTrigger><PopoverContent>Popover content</PopoverContent></Popover>
          <Tooltip><TooltipTrigger asChild><Button variant="outline">Tooltip</Button></TooltipTrigger><TooltipContent>Tooltip text</TooltipContent></Tooltip>
        </div>
      </TooltipProvider>
    </Block>
  );
}

function Feedback() {
  const [toast, setToast] = useState(true);
  return (
    <Block title="Feedback">
      <div className="grid gap-3 md:grid-cols-2">
        <Alert><Info /><AlertTitle>Default</AlertTitle><AlertDescription>Informational alert.</AlertDescription></Alert>
        <Alert variant="success"><AlertTitle>Success</AlertTitle><AlertDescription>Saved.</AlertDescription></Alert>
        <Alert variant="warning"><AlertTitle>Warning</AlertTitle><AlertDescription>Check this.</AlertDescription></Alert>
        <Alert variant="destructive"><AlertTitle>Error</AlertTitle><AlertDescription>Something failed.</AlertDescription></Alert>
      </div>
      {toast && <Toast onDismiss={() => setToast(false)} dismissLabel="Dismiss" tone="success">Toast message</Toast>}
      <Progress value={62} aria-label="Progress" />
      <div className="flex items-center gap-3"><Skeleton className="h-8 w-40" /><Skeleton className="size-8 rounded-full" /><Spinner /></div>
      <div className="grid gap-3 md:grid-cols-2">
        <EmptyState><EmptyStateTitle>Nothing here</EmptyStateTitle><EmptyStateDescription>Empty state description.</EmptyStateDescription></EmptyState>
        <ErrorState><p className="font-medium">Could not load</p><p className="text-sm text-muted-foreground">Error state description.</p></ErrorState>
      </div>
    </Block>
  );
}

function Hub() {
  const data = getScenario("default");
  const snapshot = presenceFor(data.presence);
  return (
    <Block title="Community Hub" note="Blocks from the community-hub-hero prototype (fixtures).">
      <WelcomeBanner viewer={data.viewer} showAnnouncement onCreate={noop} onSignIn={noop} onDiscussions={noop} onDetails={noop} onDismiss={noop} />
      <CategoryGrid categories={categories.slice(0, 2)} onOpen={noop} />
      <div className="grid gap-4 lg:grid-cols-2">
        <ActivityCard items={activityItems.slice(0, 3)} filter="all" onFilter={noop} onOpen={noop} onAll={noop} />
        <div className="flex flex-col gap-4"><ModerationQueue empty={false} onOpen={noop} /><WhoOnlineCard snapshot={snapshot} onAll={noop} /></div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2"><CommunityPulse snapshot={snapshot} birthdays onGreet={noop} /><RankingCard onAll={noop} /></div>
    </Block>
  );
}

export function Playground() {
  return (
    <div className="flex min-w-0 flex-col gap-4" data-testid="lab-playground">
      <Shell /><Actions /><Forms /><Data /><Overlays /><Feedback /><Hub />
    </div>
  );
}
