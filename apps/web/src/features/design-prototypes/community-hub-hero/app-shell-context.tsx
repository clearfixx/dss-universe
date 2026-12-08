"use client";

/**
 * App Shell CONTEXT for the prototype: a demonstration Navbar, Sidebar, Toolbar and Breadcrumbs so the Hero can be
 * judged in a realistic page. This is not a redesign of the production shell and imports nothing from it.
 * Responsibilities: Navbar = global navigation, Sidebar = module navigation, Toolbar = actions of this page,
 * Breadcrumbs = the user's place in the hierarchy.
 */
import { Bell, ChevronRight, Menu, Search } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

import { globalNav, moduleNav, type HubViewer } from "./fixtures";

type Notify = (message: string) => void;

function initials(name: string) {
  return name.split(/[\s-]+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}

function ModuleNav({ onPick }: { onPick: (label: string) => void }) {
  return (
    <nav aria-label="Навігація спільноти" className="flex flex-col gap-1">
      {moduleNav.map((item) => (
        <Button key={item.id} type="button" variant={"current" in item ? "secondary" : "ghost"} aria-current={"current" in item ? "page" : undefined} className="justify-start" onClick={() => onPick(item.label)}>
          {item.label}
        </Button>
      ))}
    </nav>
  );
}

export function Navbar({ viewer, notify }: { viewer: HubViewer | null; notify: Notify }) {
  const [navOpen, setNavOpen] = useState(false);
  return (
    <header className="flex h-14 items-center gap-2 bg-card px-3 sm:px-4">
      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="lg:hidden" aria-label="Відкрити навігацію"><Menu /></Button>
        </SheetTrigger>
        <SheetContent side="left">
          <SheetHeader>
            <SheetTitle>DSS Universe</SheetTitle>
            <SheetDescription>Навігація спільноти</SheetDescription>
          </SheetHeader>
          <div className="px-4 pb-4">
            <ModuleNav onPick={(label) => { notify(`Перехід: ${label}`); setNavOpen(false); }} />
          </div>
        </SheetContent>
      </Sheet>

      <span className="shrink-0 text-sm font-semibold tracking-tight">DSS Universe</span>

      <nav aria-label="Глобальна навігація" className="ml-2 hidden items-center gap-1 md:flex">
        {globalNav.map((item) => (
          <Button key={item.id} type="button" variant="ghost" size="sm" aria-current={"current" in item ? "page" : undefined} className={"current" in item ? "bg-muted" : "text-muted-foreground"} onClick={() => notify(`Перехід: ${item.label}`)}>
            {item.label}
          </Button>
        ))}
      </nav>

      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <div className="relative hidden w-56 xl:block">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input aria-label="Пошук у спільноті" placeholder="Пошук у спільноті" className="pl-8" />
        </div>
        <Button type="button" variant="ghost" size="icon" className="xl:hidden" aria-label="Пошук" onClick={() => notify("Пошук (демонстрація)")}><Search /></Button>
        {viewer ? (
          <>
            <Button type="button" variant="ghost" size="icon" aria-label="Сповіщення" onClick={() => notify("Сповіщення (демонстрація)")}><Bell /></Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="ghost" className="h-auto gap-2 px-1.5 py-1" aria-label={`Меню користувача ${viewer.name}`}>
                  <Avatar><AvatarFallback>{initials(viewer.name)}</AvatarFallback></Avatar>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuLabel className="max-w-56 wrap-anywhere">{viewer.name}</DropdownMenuLabel>
                <DropdownMenuItem onSelect={() => notify("Профіль (демонстрація)")}>Мій профіль</DropdownMenuItem>
                <DropdownMenuItem onSelect={() => notify("Мої підписки (демонстрація)")}>Мої підписки</DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => notify("Вихід (демонстрація)")}>Вийти</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        ) : (
          <Button type="button" size="sm" onClick={() => notify("Вхід (демонстрація)")}>Увійти</Button>
        )}
      </div>
    </header>
  );
}

export function Sidebar({ notify }: { notify: Notify }) {
  return (
    <aside className="hidden w-56 shrink-0 bg-card p-3 lg:block">
      <ModuleNav onPick={(label) => notify(`Перехід: ${label}`)} />
    </aside>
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
              {last ? <span aria-current="page" className="text-foreground">{label}</span> : <span>{label}</span>}
              {!last && <ChevronRight aria-hidden className="size-3.5" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** Contextual actions of THIS page only; global and module navigation live elsewhere. */
export function Toolbar({ children }: { children: ReactNode }) {
  return <div role="toolbar" aria-label="Дії сторінки" className="flex items-center gap-2">{children}</div>;
}
