"use client";

/** Overview sections below the banner: categories, activity, moderation queue, subscriptions, side lists, footer (CH-02..04). */
import { Activity, Bookmark, CircleHelp, Code2, Flame, GraduationCap, Layers, MessageSquare, Pin, ShieldCheck, Trophy, Users, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

import { initialsOf } from "@/components/ui/avatar-group";

import { queueCounts, queueLabels, ranking, type ActivityItem, type HubCategory } from "./fixtures";
import { formatCount } from "./presence-model";

const CATEGORY_ICON: Readonly<Record<HubCategory["icon"], LucideIcon>> = { code: Code2, layers: Layers, users: Users, cap: GraduationCap };

export function Panel({ icon: Icon, title, action, children, className, id }: { icon?: LucideIcon; title: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <Card id={id} className={className}>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">{Icon && <Icon aria-hidden className="size-4 text-primary" />}{title}</CardTitle>
        {action && <CardAction>{action}</CardAction>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

export function SectionTitle({ title, actionLabel, onAction }: { title: string; actionLabel: string; onAction: () => void }) {
  return (
    <div className="mt-6 mb-3 flex items-center gap-2.5">
      <h2 className="text-base font-semibold">{title}</h2>
      <Button type="button" variant="link" size="sm" className="ml-auto" onClick={onAction}>{actionLabel}</Button>
    </div>
  );
}

export function CategoryGrid({ categories, onOpen }: { categories: readonly HubCategory[]; onOpen: (category: HubCategory) => void }) {
  return (
    <div id="hub-categories" className="grid gap-3 min-[1024px]:grid-cols-2">
      {categories.map((category) => {
        const Icon = CATEGORY_ICON[category.icon];
        return (
          <button key={category.id} type="button" onClick={() => onOpen(category)} data-testid="hub-category" className="flex min-w-0 items-start gap-3.5 rounded-xl border border-card-outline bg-card p-4 text-left transition-colors outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50 max-md:gap-2 max-md:p-3 max-[419px]:flex-wrap">
            <span className="grid shrink-0 place-items-center rounded-md bg-primary/10 p-3 text-primary max-md:p-2"><Icon aria-hidden className="size-6" /></span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold wrap-anywhere">{category.name}</span>
              <span className="mt-1 mb-2 block text-[13px] text-muted-foreground wrap-anywhere">{category.description}</span>
              <span className="block text-xs text-link max-md:hidden">{category.subcategories}</span>
            </span>
            <span className="shrink-0 text-right text-xs text-muted-foreground max-md:whitespace-normal md:whitespace-nowrap max-[419px]:basis-full max-[419px]:text-left">
              <strong className="block text-[13px] font-semibold text-foreground">{category.topics} тем</strong>
              {category.replies} відповідей
              <span className="max-md:hidden"><br />Остання відповідь<br />{category.last}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function ItemRow({ item, onOpen, showReplies = true }: { item: ActivityItem; onOpen: (item: ActivityItem) => void; showReplies?: boolean }) {
  return (
    <button type="button" onClick={() => onOpen(item)} data-testid="hub-item" className="flex w-full items-center gap-2.5 rounded-lg px-1 py-3 text-left outline-none first:pt-0 hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50">
      <Avatar><AvatarFallback>{initialsOf(item.author)}</AvatarFallback></Avatar>
      <span className="min-w-0 flex-1">
        <span className="block font-medium wrap-anywhere">{item.title}</span>
        <span className="mt-0.5 block text-sm text-muted-foreground wrap-anywhere">{item.author} · {item.when}</span>
      </span>
      {showReplies && <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground tabular-nums"><MessageSquare aria-hidden className="size-3.5" />{item.replies > 99999 ? formatCount(item.replies) : item.replies}</span>}
    </button>
  );
}

function ItemList({ items, onOpen, empty }: { items: readonly ActivityItem[]; onOpen: (item: ActivityItem) => void; empty?: string }) {
  if (items.length === 0) return <p className="text-sm text-muted-foreground">{empty ?? "Нічого не знайдено."}</p>;
  return <div className="flex flex-col">{items.map((item) => <ItemRow key={item.id} item={item} onOpen={onOpen} />)}</div>;
}

export type ActivityFilter = "all" | "topic" | "reply";

export function ActivityCard({ items, filter, onFilter, onOpen, onAll }: { items: readonly ActivityItem[]; filter: ActivityFilter; onFilter: (filter: ActivityFilter) => void; onOpen: (item: ActivityItem) => void; onAll: () => void }) {
  const visible = (value: ActivityFilter) => items.filter((item) => value === "all" || item.kind === value);
  return (
    <Panel id="hub-discussions" icon={Activity} title="Останні активності" action={<Button type="button" variant="link" size="sm" onClick={onAll}>Усі →</Button>}>
      <Tabs value={filter} onValueChange={(value) => onFilter(value as ActivityFilter)}>
        <TabsList>
          <TabsTrigger value="all">Усі</TabsTrigger>
          <TabsTrigger value="topic">Теми</TabsTrigger>
          <TabsTrigger value="reply">Відповіді</TabsTrigger>
        </TabsList>
        {(["all", "topic", "reply"] as const).map((value) => <TabsContent key={value} value={value} className="pt-3"><ItemList items={visible(value)} onOpen={onOpen} /></TabsContent>)}
      </Tabs>
    </Panel>
  );
}

export function ModerationQueue({ empty, onOpen }: { empty: boolean; onOpen: (label: string) => void }) {
  return (
    <Panel id="hub-moderation" icon={ShieldCheck} title="Черга модерації" action={<Button type="button" variant="link" size="sm" onClick={() => onOpen("Moderation Center")}>До модерації →</Button>}>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {queueLabels.map((label, index) => {
          const count = empty ? 0 : queueCounts[index]!;
          return (
            <button key={label} type="button" onClick={() => onOpen(label)} className="rounded-lg bg-muted p-3 text-left outline-none hover:bg-muted/70 focus-visible:ring-3 focus-visible:ring-ring/50">
              <strong className={cn("block text-xl font-semibold tabular-nums", count === 0 && "text-success-soft")}>{count}</strong>
              <span className="text-xs text-muted-foreground">{label}</span>
            </button>
          );
        })}
      </div>
      {empty && <p className="mt-3 text-sm text-muted-foreground">Усі черги порожні.</p>}
    </Panel>
  );
}

export function SubscriptionsCard({ items, onOpen, onAll }: { items: readonly ActivityItem[]; onOpen: (item: ActivityItem) => void; onAll: () => void }) {
  return (
    <Panel icon={Bookmark} title="Мої підписки" action={<Button type="button" variant="link" size="sm" onClick={onAll}>Усі →</Button>}>
      <ItemList items={items} onOpen={onOpen} />
    </Panel>
  );
}

export function TrendingCard({ items, onOpen }: { items: readonly ActivityItem[]; onOpen: (item: ActivityItem) => void }) {
  return <Panel icon={Flame} title="Активні обговорення"><ItemList items={items} onOpen={onOpen} /></Panel>;
}

export function HelpCard({ items, onOpen, onAll }: { items: readonly ActivityItem[]; onOpen: (item: ActivityItem) => void; onAll: () => void }) {
  return (
    <Panel icon={CircleHelp} title="Потрібна допомога" action={<Button type="button" variant="link" size="sm" onClick={onAll}>Усі →</Button>}>
      <ItemList items={items} onOpen={onOpen} empty="Усі питання мають відповіді." />
    </Panel>
  );
}

export function PinnedCard({ items, onOpen }: { items: readonly ActivityItem[]; onOpen: (item: ActivityItem) => void }) {
  return <Panel icon={Pin} title="Закріплені теми"><ItemList items={items} onOpen={onOpen} /></Panel>;
}

export function RankingCard({ onAll }: { onAll: () => void }) {
  return (
    <Panel icon={Trophy} title="Рейтинг учасників" action={<Button type="button" variant="link" size="sm" onClick={onAll}>Усі →</Button>}>
      <ol className="flex flex-col gap-3">
        {ranking.map((entry, index) => (
          <li key={entry.name} className="flex items-center gap-2.5">
            <span className="w-4 text-sm text-muted-foreground tabular-nums">{index + 1}</span>
            <Avatar><AvatarFallback>{initialsOf(entry.name)}</AvatarFallback></Avatar>
            <span className="min-w-0 flex-1 truncate">{entry.name}</span>
            <strong className="font-semibold text-success-soft tabular-nums">+{entry.score}</strong>
          </li>
        ))}
      </ol>
    </Panel>
  );
}

export function HubFooter({ onDemo }: { onDemo: (label: string) => void }) {
  return (
    <footer className="mt-6 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-border py-4 text-xs text-muted-foreground max-md:pb-6">
      <strong className="font-semibold text-foreground">DSS Universe</strong>
      <span>Build. Inspire. Grow.</span>
      <span className="flex-1" />
      {["Правила спільноти", "Про DSS Universe", "Підтримка"].map((label) => <Button key={label} type="button" variant="link" size="xs" className="px-0" onClick={() => onDemo(label)}>{label === "Правила спільноти" ? "Правила" : label === "Про DSS Universe" ? "Про нас" : label}</Button>)}
      <span>© 2026</span>
    </footer>
  );
}
