"use client";

/**
 * "Хто онлайн" (right column) and "Пульс спільноти" (full width before the footer). Both are fed by ONE
 * presence snapshot (see presence-model.ts). Fixtures only: nothing here is real presence data.
 */
import { Activity, ChartNoAxesColumn, ChevronDown, Cake, Eye, User, UserPlus, Users, type LucideIcon } from "lucide-react";
import { useId, useState } from "react";

import { AvatarGroup } from "@/components/ui/avatar-group";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

import { community } from "./fixtures";
import { formatCount, formatPercent, PRESENCE_GROUP_LABEL, presenceSummary, type PresenceGroup, type PresenceSnapshot } from "./presence-model";

const GROUP_TEXT: Readonly<Record<PresenceGroup, string>> = {
  commander: "text-link",
  guardian: "text-warning-soft",
  contributor: "text-info-soft",
  member: "text-muted-foreground",
};

function LiveBadge({ children }: { children: string }) {
  return <span className="ml-auto flex items-center gap-1.5 text-xs whitespace-nowrap text-success-soft"><span aria-hidden className="size-[7px] rounded-full bg-success" />{children}</span>;
}

/** Two segments: registered users and guests. The text equivalent is the label of the image role. */
function RatioBar({ snapshot }: { snapshot: PresenceSnapshot }) {
  return (
    <div className="mt-4 border-t border-border pt-3">
      <div className="my-1 flex justify-between text-xs"><span className="text-primary">Користувачі</span><span className="text-muted-foreground">Гості</span></div>
      <div role="img" aria-label={presenceSummary(snapshot)} className="flex h-[7px] overflow-hidden rounded-full bg-muted">
        <span className="bg-primary" style={{ width: `${snapshot.memberPercent}%` }} />
        <span className="bg-muted-foreground/40" style={{ width: `${snapshot.guestPercent}%` }} />
      </div>
      <div className="my-1 flex justify-between text-xs"><span className="text-primary tabular-nums">{formatPercent(snapshot.memberPercent)}</span><span className="text-muted-foreground tabular-nums">{formatPercent(snapshot.guestPercent)}</span></div>
    </div>
  );
}

function Metric({ value, label, big }: { value: number; label: string; big?: boolean }) {
  return <div><strong className={cn("block leading-tight font-semibold tabular-nums", big ? "text-[25px]" : "text-[25px]")}>{formatCount(value)}</strong><span className="mt-1 block text-sm text-muted-foreground">{label}</span></div>;
}

export function WhoOnlineCard({ snapshot, onAll }: { snapshot: PresenceSnapshot; onAll: () => void }) {
  return (
    <Card id="hub-online">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Users aria-hidden className="size-4 text-primary" />Хто онлайн<LiveBadge>{`${formatCount(snapshot.total)} онлайн`}</LiveBadge></CardTitle>
      </CardHeader>
      <CardContent>
        <p className="sr-only">{presenceSummary(snapshot)}</p>
        <div className="mb-4 flex flex-wrap gap-6"><Metric value={snapshot.members} label="Користувачі" /><Metric value={snapshot.guests} label="Гості" /></div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          {snapshot.avatars.length > 0
            ? <AvatarGroup surface="card" max={4} members={[...snapshot.avatars]} label={`Користувачі онлайн: ${formatCount(snapshot.members)}`} />
            : <span className="text-sm text-muted-foreground">Немає учасників</span>}
          <Button type="button" variant="link" size="sm" className="px-0" onClick={onAll}>Дивитись усіх →</Button>
        </div>
        <RatioBar snapshot={snapshot} />
      </CardContent>
    </Card>
  );
}

export function OnlineList({ snapshot }: { snapshot: PresenceSnapshot }) {
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm text-muted-foreground">{formatCount(snapshot.members)} користувачів · {formatCount(snapshot.guests)} гостей</p>
      {snapshot.listed.length > 0 ? (
        <>
          <ul className="flex flex-col gap-2">
            {snapshot.listed.map((person) => <li key={person.id} className="flex items-center justify-between gap-3"><span className="min-w-0 truncate">{person.name}</span><span className={cn("text-xs", GROUP_TEXT[person.group])}>{PRESENCE_GROUP_LABEL[person.group]}</span></li>)}
          </ul>
          <p className="text-xs text-muted-foreground">Демонстраційний фрагмент списку. У production цей перегляд веде на сторінку учасників онлайн.</p>
        </>
      ) : <p className="text-sm text-muted-foreground">Зареєстрованих учасників онлайн немає.</p>}
    </div>
  );
}

function Tile({ icon: Icon, value, label }: { icon: LucideIcon; value: number; label: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-muted p-3">
      <Icon aria-hidden className="mb-2 size-4 text-primary" />
      <strong className="block text-2xl leading-tight font-semibold tabular-nums">{formatCount(value)}</strong>
      <span className="text-sm text-muted-foreground">{label}</span>
    </div>
  );
}

function Fact({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 items-start gap-3">
      <span className="grid shrink-0 place-items-center rounded-md bg-muted p-2 text-primary"><Icon aria-hidden className="size-4" /></span>
      <div className="min-w-0"><span className="block text-xs text-muted-foreground">{label}</span>{children}</div>
    </div>
  );
}

export function CommunityPulse({ snapshot, birthdays, onGreet }: { snapshot: PresenceSnapshot; birthdays: boolean; onGreet: () => void }) {
  const [expanded, setExpanded] = useState(false);
  const listId = useId();
  return (
    <Card id="hub-pulse" className="mt-6">
      <CardHeader>
        <CardTitle className="flex items-center gap-2"><Activity aria-hidden className="size-4 text-primary" />Пульс спільноти<LiveBadge>Наживо</LiveBadge></CardTitle>
      </CardHeader>
      <CardContent>
        <p className="sr-only">{presenceSummary(snapshot)}</p>
        <div className="grid gap-6 min-[768px]:grid-cols-[1.2fr_1fr]">
          <div className="min-w-0">
            <div className="grid gap-3 min-[420px]:grid-cols-3"><Tile icon={Users} value={snapshot.total} label="Загалом онлайн" /><Tile icon={User} value={snapshot.members} label="Користувачі" /><Tile icon={Eye} value={snapshot.guests} label="Гості" /></div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
              {snapshot.avatars.length > 0
                ? <AvatarGroup surface="card" max={7} members={[...snapshot.avatars]} label={`Користувачі онлайн: ${formatCount(snapshot.members)}`} />
                : <span className="text-sm text-muted-foreground">Немає учасників</span>}
              <Button type="button" variant="link" size="sm" className="px-0" aria-expanded={expanded} aria-controls={listId} onClick={() => setExpanded((value) => !value)}>
                {expanded ? "Згорнути" : "Дивитись усіх"}<ChevronDown aria-hidden className={cn("transition-transform", expanded && "rotate-180")} />
              </Button>
            </div>
            <div id={listId} hidden={!expanded} className="mt-3 rounded-lg bg-muted p-3"><OnlineList snapshot={snapshot} /></div>
            <ul aria-label="Групи учасників (демонстраційні)" className="mt-4 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
              {(Object.keys(PRESENCE_GROUP_LABEL) as PresenceGroup[]).map((group) => <li key={group} className={GROUP_TEXT[group]}>● {PRESENCE_GROUP_LABEL[group]}</li>)}
            </ul>
          </div>
          <div className="grid min-w-0 content-center gap-4 min-[768px]:border-l min-[768px]:border-border min-[768px]:pl-6 max-[767px]:border-t max-[767px]:border-border max-[767px]:pt-4 max-[767px]:grid-cols-2">
            <Fact icon={ChartNoAxesColumn} label="Рекорд онлайн"><strong className="block text-lg font-semibold tabular-nums">{community.record.value}</strong><span className="text-xs text-muted-foreground">{community.record.date}</span></Fact>
            <Fact icon={UserPlus} label="Новий учасник"><strong className="block font-semibold wrap-anywhere text-link">{community.newcomer}</strong><span className="text-xs text-muted-foreground">Приєднався сьогодні</span></Fact>
            <Fact icon={Cake} label="Іменинники сьогодні">
              {birthdays
                ? <><strong className="block font-semibold wrap-anywhere">{community.birthdays.names}</strong><Button type="button" variant="outline" size="xs" className="mt-1" onClick={onGreet}>Привітати</Button></>
                : <strong className="block font-semibold text-muted-foreground">Сьогодні немає</strong>}
            </Fact>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
