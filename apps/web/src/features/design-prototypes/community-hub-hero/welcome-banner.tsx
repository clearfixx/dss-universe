"use client";

/**
 * Community Welcome Banner (CH-21): identity, greeting, purpose, slogan, two actions, four figures and an optional
 * notice. A dismissed or absent notice leaves no empty container behind.
 */
import { FileText, LayoutGrid, Megaphone, MessageSquare, Plus, Users, X, type LucideIcon } from "lucide-react";

import { Button } from "@/components/ui/button";

import { announcement, greetingFor, heroStats, type HubViewer } from "./fixtures";

const STAT_ICON: Readonly<Record<(typeof heroStats)[number]["id"], LucideIcon>> = { members: Users, topics: MessageSquare, posts: FileText, sections: LayoutGrid };

export function WelcomeBanner({ viewer, showAnnouncement, onCreate, onSignIn, onDiscussions, onDetails, onDismiss }: {
  viewer: HubViewer; showAnnouncement: boolean; onCreate: () => void; onSignIn: () => void; onDiscussions: () => void; onDetails: () => void; onDismiss: () => void;
}) {
  return (
    <section aria-labelledby="hub-hero-title" className="relative overflow-hidden rounded-xl border border-card-outline bg-card p-4 md:p-6" data-testid="hub-hero">
      <div aria-hidden className="pointer-events-none absolute -top-20 -right-24 size-[300px] rounded-full border border-border">
        <div className="absolute right-[22px] bottom-[15px] size-[155px] rounded-full bg-primary/10" />
      </div>
      <div className="relative grid gap-4 min-[1190px]:grid-cols-[1.1fr_1fr] min-[1190px]:gap-6">
        <div className="flex min-w-0 items-center gap-2.5 md:gap-[18px] max-md:items-start">
          {/* Static brand asset of the application; decorative next to the visible name. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/brand/dss-logo-mark.svg" alt="" width={70} height={61} className="h-[30px] w-[34px] shrink-0 md:h-[42px] md:w-12 min-[1024px]:h-[61px] min-[1024px]:w-[70px]" />
          <div className="min-w-0">
            <p className="mb-2 text-[11px] font-semibold tracking-[0.13em] text-primary">DSS COMMUNITY HUB</p>
            <h1 id="hub-hero-title" className="font-heading text-[23px] leading-tight font-semibold wrap-anywhere md:text-[28px]">{greetingFor(viewer)}</h1>
            <p className="my-2.5 max-w-[470px] text-muted-foreground">Спільнота DSS Universe — місце для обговорень, обміну досвідом та розвитку спільних ідей.</p>
            <p className="text-[17px] font-semibold tracking-wide text-link">Build. Inspire. Grow.</p>
          </div>
        </div>
        <div className="flex min-w-0 flex-col justify-center gap-[18px] min-[1190px]:border-l min-[1190px]:border-border min-[1190px]:pl-6">
          <div className="grid gap-2.5 md:flex md:flex-wrap">
            {viewer.role === "guest"
              ? <Button type="button" onClick={onSignIn}>Увійти</Button>
              : <Button type="button" onClick={onCreate}><Plus data-icon="inline-start" />Створити тему</Button>}
            <Button type="button" variant="outline" onClick={onDiscussions}>Усі обговорення →</Button>
          </div>
          <dl className="grid max-w-[650px] grid-cols-4 gap-1.5 md:gap-3">
            {heroStats.map((stat) => {
              const Icon = STAT_ICON[stat.id];
              return (
                <div key={stat.id} className="flex min-w-0 items-center gap-2 max-md:flex-col max-md:gap-0.5 max-md:text-center">
                  <Icon aria-hidden className="size-[22px] shrink-0 text-primary max-[1439px]:size-[18px]" />
                  <div className="min-w-0">
                    <dd className="text-[15px] font-semibold whitespace-nowrap tabular-nums md:text-base min-[1440px]:text-[19px]">{stat.value}</dd>
                    <dt className="text-[10px] text-muted-foreground md:text-sm">{stat.label}</dt>
                  </div>
                </div>
              );
            })}
          </dl>
        </div>
      </div>
      {showAnnouncement && (
        <section aria-label="Оголошення" className="relative mt-[22px] flex flex-wrap items-center gap-2 rounded-md bg-warning/10 p-3 md:flex-nowrap md:gap-3" data-testid="hub-announcement">
          <Megaphone aria-hidden className="size-[18px] shrink-0 text-warning-soft" />
          <strong className="font-semibold text-warning-soft">{announcement.title}</strong>
          <span className="order-3 basis-full text-foreground md:order-none md:flex-1 md:basis-auto">{announcement.text}</span>
          <Button type="button" variant="link" size="sm" className="ml-auto md:ml-0" onClick={onDetails}>Детальніше →</Button>
          <Button type="button" variant="ghost" size="icon-sm" aria-label="Закрити оголошення" onClick={onDismiss}><X /></Button>
        </section>
      )}
    </section>
  );
}
