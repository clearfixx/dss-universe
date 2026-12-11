"use client";

/**
 * App Shell CONTEXT for the prototype: demonstration Navbar, Sidebar, Breadcrumbs and Toolbar so the Overview can be
 * judged in a realistic page. It is not a redesign of the production shell and imports nothing from it.
 * Responsibilities: Navbar = global navigation, Sidebar = module navigation (one component driven by configuration),
 * Toolbar = actions of this page, Breadcrumbs = the user's place in the hierarchy.
 */
import { Bell, Bookmark, Check, ChevronDown, ChevronRight, LayoutGrid, Menu, Plus, Search } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";

import type { HubViewer } from "./fixtures";
import {
  canSeeSideItem, HUB_GROUPS, HUB_SECTIONS, OTHER_MODULE_ICONS, OTHER_MODULE_ITEMS, visibleModules,
  type ModuleId, type SideItem, type SideTarget,
} from "./shell-config";

export type ShellActions = Readonly<{
  selectModule: (id: ModuleId) => void;
  demo: (label: string) => void;
  create: () => void;
  goto: (target: SideTarget, itemId?: string, label?: string) => void;
}>;

export type SidebarCounts = Readonly<{ unread: string; online: number; moderation: number }>;

function ModuleMenuItem({ id, label, active, onSelect }: { id: ModuleId; label: string; active: boolean; onSelect: (id: ModuleId) => void }) {
  return (
    <DropdownMenuItem aria-current={active ? "page" : undefined} onSelect={() => onSelect(id)} className="justify-between gap-4">
      {label}
      {active ? <Check aria-hidden className="size-4" /> : null}
    </DropdownMenuItem>
  );
}

const activeClass = "bg-nav-active text-foreground";

export function Navbar({
  viewer, activeModule, actions, searchOpen, onSearchToggle, search, onSearch, searchRef, renderSidebar,
}: {
  viewer: HubViewer; activeModule: ModuleId; actions: ShellActions; searchOpen: boolean; onSearchToggle: () => void;
  search: string; onSearch: (value: string) => void; searchRef: React.RefObject<HTMLInputElement | null>; renderSidebar: (close: () => void) => ReactNode;
}) {
  const modules = visibleModules(viewer.role);
  const primary = modules.filter((module) => module.slot === "primary");
  const more = modules.filter((module) => module.slot === "more");
  const activeInMore = more.find((module) => module.id === activeModule);
  const active = modules.find((module) => module.id === activeModule);
  const authed = viewer.role !== "guest";
  const [sheetOpen, setSheetOpen] = useState(false);

  return (
    <header className="z-20 shrink-0 bg-surface-navbar">
      <div className="flex h-[60px] items-center gap-2 px-3 md:gap-3 md:px-5 min-[1440px]:gap-4">
        <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
          <SheetTrigger asChild>
            <Button type="button" variant="ghost" size="icon" className="min-[1024px]:hidden" aria-label="Відкрити навігацію модуля"><Menu /></Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-72 max-w-[85vw] overflow-y-auto p-3">
            <SheetHeader className="p-2">
              <SheetTitle>{active?.label ?? "Навігація"}</SheetTitle>
              <SheetDescription className="sr-only">Навігація активного модуля</SheetDescription>
            </SheetHeader>
            {renderSidebar(() => setSheetOpen(false))}
          </SheetContent>
        </Sheet>

        <div className="flex shrink-0 items-center gap-2 font-semibold whitespace-nowrap">
          {/* Static brand asset of the application; decorative next to the visible name. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/dss-logo-mark.svg" alt="" width={40} height={35} className="h-[30px] w-[34px] shrink-0 md:h-[35px] md:w-10" />
          <span className="max-md:sr-only">DSS UNIVERSE</span>
        </div>

        <nav aria-label="Модулі" className="hidden items-center gap-1 min-[1190px]:flex">
          {primary.map((module) => (
            <Button key={module.id} type="button" variant="ghost" aria-current={module.id === activeModule ? "page" : undefined} className={cn("text-muted-foreground max-[1439px]:px-2", module.id === activeModule && activeClass)} onClick={() => actions.selectModule(module.id)}>
              {module.label}
            </Button>
          ))}
          {more.length > 0 && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" aria-current={activeInMore ? "page" : undefined} className={cn("text-muted-foreground max-[1439px]:px-2", activeInMore && activeClass)}>
                  {activeInMore ? `Більше · ${activeInMore.label}` : "Більше"}<ChevronDown aria-hidden />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start">
                <DropdownMenuLabel>Більше</DropdownMenuLabel>
                {more.map((module) => <ModuleMenuItem key={module.id} id={module.id} label={module.label} active={module.id === activeModule} onSelect={actions.selectModule} />)}
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => actions.demo("Правила спільноти")}>Правила спільноти</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Про DSS Universe")}>Про DSS Universe</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </nav>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button type="button" variant="ghost" className="min-[1190px]:hidden" aria-label={`Модулі: ${active?.label ?? ""}`}>
              <LayoutGrid aria-hidden /><span className="max-md:sr-only">{active?.label ?? "Модулі"}</span><ChevronDown aria-hidden className="max-md:hidden" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuLabel>Модулі</DropdownMenuLabel>
            {modules.map((module) => <ModuleMenuItem key={module.id} id={module.id} label={module.label} active={module.id === activeModule} onSelect={actions.selectModule} />)}
          </DropdownMenuContent>
        </DropdownMenu>

        <div className="flex-1" />

        <div className="relative hidden w-[150px] min-w-24 shrink md:block min-[1440px]:w-[190px]">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input ref={searchRef} aria-label="Пошук у спільноті" placeholder="Пошук у спільноті…" className="pl-8" value={search} onChange={(event) => onSearch(event.target.value)} />
        </div>
        <Button type="button" variant="ghost" size="icon" className="md:hidden" aria-label="Пошук" aria-expanded={searchOpen} onClick={onSearchToggle}><Search /></Button>

        {authed ? (
          <>
            <Button type="button" variant="ghost" size="icon" className="hidden min-[1024px]:inline-flex" aria-label="Quick Add: створити тему" onClick={actions.create}><Plus /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="icon" className="hidden min-[1024px]:inline-flex" aria-label="Закладки"><Bookmark /></Button></DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => actions.demo("Мої закладки")}>Мої закладки</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Збережені теми")}>Збережені теми</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" size="icon" aria-label="Сповіщення: 3 нових" className="relative"><Bell /><span aria-hidden className="absolute top-1 right-0.5 text-xs leading-none font-semibold text-warning-soft">3</span></Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => actions.demo("Нова відповідь у темі")}>Нова відповідь у темі</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Оновлення спільноти")}>Оновлення спільноти</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Усі сповіщення")}>Усі сповіщення</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" className="h-auto gap-2 px-1.5 py-1" aria-label={`Personal Hub: ${viewer.name}`}>
                  <Avatar><AvatarFallback>{viewer.initials}</AvatarFallback></Avatar>
                  <span className="max-w-24 truncate max-[1023px]:hidden min-[1440px]:max-w-40">{viewer.name}</span><ChevronDown aria-hidden className="max-[1023px]:hidden" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="max-w-56 wrap-anywhere">{viewer.name}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => actions.demo("Мій профіль")}>Мій профіль</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Personal Hub")}>Personal Hub</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => actions.demo("Налаштування")}>Налаштування</DropdownMenuItem>
                {viewer.role === "admin" && <DropdownMenuItem onSelect={() => actions.selectModule("command-deck")}>Command Deck</DropdownMenuItem>}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <Button type="button" size="sm" onClick={() => actions.demo("Вхід до спільноти")}>Увійти</Button>
        )}
      </div>
      {searchOpen && (
        <div className="px-3 pb-3 md:hidden">
          <Input aria-label="Пошук у спільноті" placeholder="Пошук у спільноті…" value={search} onChange={(event) => onSearch(event.target.value)} autoFocus />
        </div>
      )}
    </header>
  );
}

function itemCount(item: SideItem, counts: SidebarCounts): string | number | undefined {
  if (item.count === "unread") return counts.unread;
  if (item.count === "online") return counts.online;
  if (item.count === "moderation") return counts.moderation;
  return undefined;
}

/** One Sidebar for every module. `rail` is the collapsed laptop form: icons only, names via aria-label and title. */
export function SidebarNav({
  viewer, moduleId, rail, counts, activeItem, openSections, onToggleSection, actions,
}: {
  viewer: HubViewer; moduleId: ModuleId; rail: boolean; counts: SidebarCounts; activeItem: string;
  openSections: Readonly<Record<string, boolean>>; onToggleSection: (id: string) => void; actions: ShellActions;
}) {
  const row = "justify-start gap-2.5 px-2.5 font-normal text-muted-foreground [&_svg]:size-[18px] [&_svg]:stroke-[1.6]";
  const railRow = "justify-center px-0";

  if (moduleId !== "community-hub") {
    const labels = OTHER_MODULE_ITEMS[moduleId];
    return (
      <nav aria-label="Навігація модуля" className="flex flex-col gap-1">
        {!rail && <p className="px-2.5 pt-1 pb-2 text-xs font-medium tracking-wider text-muted-foreground uppercase">{moduleId.replace("-", " ")}</p>}
        {labels.map((label, index) => {
          const Icon = OTHER_MODULE_ICONS[index % OTHER_MODULE_ICONS.length]!;
          return (
            <Button key={label} type="button" variant="ghost" title={label} aria-label={rail ? label : undefined} aria-current={index === 0 ? "page" : undefined} className={cn(row, rail && railRow, index === 0 && activeClass)} onClick={() => actions.demo(label)}>
              <Icon aria-hidden />{!rail && <span className="truncate">{label}</span>}
            </Button>
          );
        })}
      </nav>
    );
  }

  return (
    <nav aria-label="Навігація Community Hub" className="flex flex-col gap-1">
      {HUB_GROUPS.map((group) => (
        <div key={group.id} className="flex flex-col gap-1">
          {!rail && <p className="px-2.5 pt-4 pb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase first:pt-1">{group.title}</p>}
          {group.items.filter((item) => canSeeSideItem(item, viewer.role)).map((item) => {
            const Icon = item.icon;
            const count = itemCount(item, counts);
            const current = item.id === activeItem;
            return (
              <Button key={item.id} type="button" variant="ghost" title={item.label} aria-label={rail ? item.label : undefined} aria-current={current ? "page" : undefined} className={cn(row, rail && railRow, current && activeClass)} onClick={() => actions.goto(item.target, item.id, item.label)}>
                <Icon aria-hidden />
                {!rail && <span className="truncate">{item.label}</span>}
                {!rail && count !== undefined && <span className="ml-auto text-xs text-primary tabular-nums">{count}</span>}
              </Button>
            );
          })}
        </div>
      ))}
      {!rail && (
        <div className="flex flex-col gap-1">
          <p className="px-2.5 pt-4 pb-1 text-xs font-medium tracking-wider text-muted-foreground uppercase">Розділи форуму</p>
          {HUB_SECTIONS.map((section) => {
            const Icon = section.icon;
            const open = openSections[section.id] ?? false;
            return (
              <div key={section.id} className="flex flex-col gap-0.5">
                <Button type="button" variant="ghost" aria-expanded={open} aria-controls={`hub-tree-${section.id}`} className={cn(row, "aria-expanded:bg-transparent hover:bg-muted", open && "font-medium text-foreground")} onClick={() => onToggleSection(section.id)}>
                  <Icon aria-hidden /><span className="truncate">{section.label}</span><ChevronDown aria-hidden className={cn("ml-auto transition-transform", open && "rotate-180")} />
                </Button>
                {open && (
                  <div id={`hub-tree-${section.id}`} className="mb-1 flex flex-col gap-0.5">
                    {section.children.map((child) => <Button key={child} type="button" variant="ghost" size="sm" className="justify-start pr-2.5 pl-9 text-[13px] font-normal text-muted-foreground hover:text-foreground" onClick={() => actions.demo(child)}><span className="truncate">{child}</span></Button>)}
                  </div>
                )}
              </div>
            );
          })}
          <p className="px-2.5 pt-6 text-xs font-medium tracking-wider text-muted-foreground">Build. Inspire. Grow.</p>
        </div>
      )}
    </nav>
  );
}

export function Breadcrumbs({ trail }: { trail: readonly string[] }) {
  return (
    <nav aria-label="Навігаційний ланцюжок" className="min-w-0">
      <ol className="flex flex-wrap items-center gap-1 text-sm text-muted-foreground">
        {trail.map((label, index) => {
          const last = index === trail.length - 1;
          return (
            <li key={label} className="flex items-center gap-1">
              {last ? <span aria-current="page" className="font-medium text-foreground">{label}</span> : <span>{label}</span>}
              {!last && <ChevronRight aria-hidden className="size-3.5" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Contextual actions of THIS page only; global and module navigation live elsewhere. */
export function Toolbar({ viewer, actions }: { viewer: HubViewer; actions: ShellActions }) {
  return (
    <div role="toolbar" aria-label="Дії сторінки" className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button type="button" variant="ghost" size="sm">Дії<ChevronDown aria-hidden /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {viewer.role !== "guest" && <DropdownMenuItem onSelect={actions.create}>Створити тему</DropdownMenuItem>}
          <DropdownMenuItem onSelect={() => actions.demo("Правила спільноти")}>Правила спільноти</DropdownMenuItem>
          {viewer.role === "admin" && <DropdownMenuItem onSelect={() => actions.goto("moderation", "moderation", "Модерація")}>Модерація</DropdownMenuItem>}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Sidebar state shared by the full, the rail and the sheet instances. */
export function useSidebarSections(): [Readonly<Record<string, boolean>>, (id: string) => void] {
  const [open, setOpen] = useState<Record<string, boolean>>({ dev: true });
  return [open, (id) => setOpen((current) => ({ ...current, [id]: !current[id] }))];
}
