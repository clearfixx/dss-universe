"use client";

/**
 * Community Hub — Overview (Revision 03, Draft). Composes shared UI components and local fixtures only: no production
 * containers, no data access, nothing persisted. The component is keyed by scenario so switching scenarios always
 * starts from a clean local state (the Studio's Reset reloads the frame the same way).
 */
import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";

import type { PrototypeProps } from "../types";
import { Breadcrumbs, Navbar, SidebarNav, Toolbar, useSidebarSections, type ShellActions } from "./app-shell-context";
import { CreateTopicDialog } from "./create-topic-dialog";
import {
  activityItems, announcement, categories, getScenario, helpItems, longActivity, pinnedItems, queueCounts, subscriptionItems, trendingItems,
  type ActivityItem, type HubCategory,
} from "./fixtures";
import {
  ActivityCard, CategoryGrid, HelpCard, HubFooter, ModerationQueue, PinnedCard, RankingCard, SectionTitle, SubscriptionsCard, TrendingCard,
  type ActivityFilter,
} from "./hub-content";
import { CommunityPulse, OnlineList, WhoOnlineCard } from "./online-widgets";
import { presenceFor } from "./presence-model";
import { SHELL_MODULES, type ModuleId, type SideTarget } from "./shell-config";
import { WelcomeBanner } from "./welcome-banner";

type Modal = Readonly<{ title: string; body: ReactNode }> | null;

const SCROLL_IDS: Partial<Record<SideTarget, string>> = { discussions: "hub-discussions", categories: "hub-categories", moderation: "hub-moderation", online: "hub-online" };

function CommunityHubOverview({ scenario }: PrototypeProps) {
  const data = getScenario(scenario);
  const { viewer } = data;
  const snapshot = presenceFor(data.presence);

  const [moduleId, setModuleId] = useState<ModuleId>("community-hub");
  const [modal, setModal] = useState<Modal>(null);
  const [composer, setComposer] = useState(false);
  const [toast, setToast] = useState("");
  const [dismissed, setDismissed] = useState(false);
  const [filter, setFilter] = useState<ActivityFilter>("all");
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [added, setAdded] = useState<readonly ActivityItem[]>([]);
  const [activeItem, setActiveItem] = useState("overview");
  const [openSections, toggleSection] = useSidebarSections();
  const searchRef = useRef<HTMLInputElement>(null);
  const mainRef = useRef<HTMLElement>(null);
  // Dialogs here open from menus and buttons without a Radix Trigger, so focus is returned explicitly to the
  // last control outside menus and dialogs.
  const lastOutside = useRef<HTMLElement | null>(null);
  const returnFocus = useCallback((event: Event) => { event.preventDefault(); lastOutside.current?.focus(); }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(""), 2800);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    const onFocusIn = (event: FocusEvent) => {
      const target = event.target instanceof HTMLElement ? event.target : null;
      if (target && !target.closest('[role="menu"],[role="dialog"],[role="listbox"]')) lastOutside.current = target;
    };
    document.addEventListener("focusin", onFocusIn);
    return () => document.removeEventListener("focusin", onFocusIn);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setSearchOpen(true);
        searchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const openTopic = useCallback((item: ActivityItem) => setModal({
    title: item.title,
    body: <><p className="text-sm text-muted-foreground">Демонстраційна тема. Повноцінна сторінка теми буде окремим прототипом.</p><p className="mt-3">Обговорення досвіду розробки та практичних рішень у DSS Universe.</p></>,
  }), []);
  const openDemo = useCallback((label: string) => setModal({ title: label, body: <p className="text-sm text-muted-foreground">Демонстраційна навігація. Цей екран не входить до поточного прототипу.</p> }), []);
  const openCategory = (category: HubCategory) => setModal({
    title: category.name,
    body: <div className="flex flex-col gap-3"><p>{category.description}</p><p className="text-sm text-muted-foreground">{category.subcategories}</p><p>{category.topics} тем · {category.replies} відповідей</p></div>,
  });
  const openOnline = () => setModal({ title: "Хто онлайн", body: <OnlineList snapshot={snapshot} /> });

  const scrollTo = (target: SideTarget) => {
    const id = SCROLL_IDS[target];
    const element = id ? document.getElementById(id) : null;
    if (element) element.scrollIntoView({ block: "start" });
    else mainRef.current?.scrollTo({ top: 0 });
  };

  const actions: ShellActions = {
    selectModule: (id) => { setModuleId(id); mainRef.current?.scrollTo({ top: 0 }); },
    demo: openDemo,
    create: () => (viewer.role === "guest" ? setToast("Увійдіть, щоб створити тему") : setComposer(true)),
    goto: (target, itemId, label) => {
      if (itemId && target !== "demo" && target !== "online") setActiveItem(itemId);
      if (target === "online") openOnline();
      else if (target === "demo") openDemo(label ?? "Розділ");
      else scrollTo(target);
    },
  };

  const moderation = data.moderationEmpty ? 0 : queueCounts.reduce<number>((sum, value) => sum + value, 0);
  const counts = { unread: "24", online: snapshot.total, moderation } as const;
  const sidebarProps = { viewer, moduleId, counts, activeItem, openSections, onToggleSection: toggleSection, actions } as const;
  const activeLabel = SHELL_MODULES.find((module) => module.id === moduleId)?.label ?? "";

  const pool = [...added, ...(data.longContent ? [longActivity] : []), ...activityItems];
  const query = search.trim().toLowerCase();
  const matching = pool.filter((item) => item.title.toLowerCase().includes(query));

  const cards: Record<string, ReactNode> = {
    activity: <ActivityCard items={matching} filter={filter} onFilter={setFilter} onOpen={openTopic} onAll={() => scrollTo("discussions")} />,
    moderation: <ModerationQueue empty={data.moderationEmpty} onOpen={openDemo} />,
    subscriptions: <SubscriptionsCard items={subscriptionItems} onOpen={openTopic} onAll={() => openDemo("Усі підписки")} />,
    trending: <TrendingCard items={trendingItems} onOpen={openTopic} />,
    help: <HelpCard items={helpItems} onOpen={openTopic} onAll={() => openDemo("Питання без відповідей")} />,
    pinned: <PinnedCard items={pinnedItems} onOpen={openTopic} />,
    online: <WhoOnlineCard snapshot={snapshot} onAll={openOnline} />,
    ranking: <RankingCard onAll={() => openDemo("Рейтинг учасників")} />,
  };
  // Blocks the role may not see are absent; the ranking moves left when the left column would otherwise end far
  // above the right one, so no empty gap opens before Community Pulse (no content is added to fill space).
  const columns = viewer.role === "admin"
    ? { left: ["activity", "moderation", "subscriptions", "help"], right: ["trending", "pinned", "online", "ranking"] }
    : viewer.role === "member"
      ? { left: ["activity", "subscriptions", "ranking"], right: ["trending", "help", "pinned", "online"] }
      : { left: ["activity", "ranking"], right: ["trending", "help", "pinned", "online"] };

  return (
    <div className="relative flex h-dvh flex-col overflow-hidden bg-[color-mix(in_oklab,var(--background)_82%,black)] text-foreground" data-scenario={scenario} data-module={moduleId}>
      <Navbar
        viewer={viewer} activeModule={moduleId} actions={actions} searchOpen={searchOpen} onSearchToggle={() => setSearchOpen((open) => !open)}
        search={search} onSearch={setSearch} searchRef={searchRef}
        renderSidebar={(close) => <SidebarNav {...sidebarProps} rail={false} actions={{ ...actions, selectModule: (id) => { close(); actions.selectModule(id); }, goto: (...args) => { close(); actions.goto(...args); }, demo: (label) => { close(); actions.demo(label); } }} />}
      />
      <div className="flex min-h-0 min-w-0 flex-1">
        <aside className="hidden w-[230px] shrink-0 overflow-y-auto bg-[color-mix(in_oklab,var(--card)_88%,var(--background))] p-3 min-[1440px]:block" aria-label="Бічна панель" data-testid="hub-sidebar"><SidebarNav {...sidebarProps} rail={false} /></aside>
        <aside className="hidden w-16 shrink-0 overflow-y-auto bg-[color-mix(in_oklab,var(--card)_88%,var(--background))] py-3 min-[1024px]:max-[1439px]:block" aria-label="Бічна панель (згорнута)" data-testid="hub-rail"><SidebarNav {...sidebarProps} rail /></aside>

        <main ref={mainRef} className="relative min-w-0 flex-1 overflow-y-auto" data-testid="hub-main"><div className="mx-auto flex w-full max-w-[1800px] flex-col p-3 md:p-5 min-[1440px]:px-[26px] min-[1440px]:py-[22px]">
          <div className="mb-[18px] flex items-center gap-2.5">
            <Breadcrumbs trail={["DSS Universe", activeLabel]} />
            <span className="flex-1" />
            <Toolbar viewer={viewer} actions={actions} />
          </div>

          {moduleId !== "community-hub" ? (
            <section className="rounded-xl border border-card-outline bg-card p-4" data-testid="hub-module-preview">
              <h1 className="text-base font-semibold">{activeLabel}</h1>
              <p className="my-3 text-sm text-muted-foreground">Демонстрація навігації модуля. Повний екран поза межами цього прототипу.</p>
              <Button type="button" variant="outline" onClick={() => actions.selectModule("community-hub")}>Повернутися до Community Hub</Button>
            </section>
          ) : (
            <>
              <WelcomeBanner
                viewer={viewer} showAnnouncement={data.announcement && !dismissed} onCreate={actions.create} onSignIn={() => openDemo("Вхід до спільноти")}
                onDiscussions={() => scrollTo("discussions")} onDismiss={() => { setDismissed(true); setToast("Оголошення закрито"); }}
                onDetails={() => setModal({ title: announcement.title, body: <><p>{announcement.text}</p><p className="mt-3 text-sm text-muted-foreground">{announcement.details}</p></> })}
              />
              <SectionTitle title="Розділи спільноти" actionLabel="Усі розділи →" onAction={() => scrollTo("categories")} />
              <CategoryGrid categories={categories} onOpen={openCategory} />

              <div className="mt-4 grid gap-4 min-[1024px]:grid-cols-[minmax(0,1.6fr)_minmax(240px,1fr)] min-[1440px]:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
                <div className="flex min-w-0 flex-col gap-4">{columns.left.map((id) => <Fragment key={id}>{cards[id]}</Fragment>)}</div>
                <div className="flex min-w-0 flex-col gap-4">{columns.right.map((id) => <Fragment key={id}>{cards[id]}</Fragment>)}</div>
              </div>

              <CommunityPulse snapshot={snapshot} birthdays={data.birthdays} onGreet={() => setToast("Привітання надіслано (демонстрація)")} />
            </>
          )}
          <HubFooter onDemo={openDemo} />
        </div></main>
      </div>

      <CreateTopicDialog onCloseAutoFocus={returnFocus} open={composer} onOpenChange={setComposer} categories={categories} onSubmit={(title) => {
        setAdded((list) => [{ id: `new-${list.length}`, title, author: viewer.name, when: "щойно", replies: 0, kind: "topic" }, ...list]);
        setFilter("all");
        setToast("Тему додано лише до демонстрації");
      }} />
      <Dialog open={modal !== null} onOpenChange={(open) => { if (!open) setModal(null); }}>
        <DialogContent onCloseAutoFocus={returnFocus}>
          <DialogHeader><DialogTitle className="wrap-anywhere">{modal?.title}</DialogTitle><DialogDescription className="sr-only">Демонстраційний перегляд</DialogDescription></DialogHeader>
          {modal?.body}
          <DialogFooter><DialogClose asChild><Button type="button" variant="outline">Закрити</Button></DialogClose></DialogFooter>
        </DialogContent>
      </Dialog>
      {toast && <div role="status" data-testid="hub-notice" className="fixed right-5 bottom-5 z-50 rounded-lg bg-popover px-4 py-3 text-sm text-popover-foreground shadow-lg">{toast}</div>}
    </div>
  );
}

export default function CommunityHubHeroPrototype({ scenario }: PrototypeProps) {
  return <CommunityHubOverview key={scenario} scenario={scenario} />;
}
