"use client";

/**
 * Community Welcome Banner: the subject of this design study. Identity, greeting, purpose, the primary action,
 * an optional notice and one compact helper block. A dismissed or absent notice leaves no empty container.
 */
import { Megaphone, Plus, TriangleAlert, X } from "lucide-react";
import { useState } from "react";

import { AvatarGroup } from "@/components/ui/avatar-group";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

import { CreateTopicDialog } from "./create-topic-dialog";
import { onlineMembers, type HubAnnouncement, type HubCategory, type HubViewer } from "./fixtures";

function Notice({ announcement, onDismiss, onAction }: { announcement: HubAnnouncement; onDismiss: () => void; onAction: () => void }) {
  const Icon = announcement.tone === "warning" ? TriangleAlert : Megaphone;
  return (
    <section aria-label="Оголошення" className="flex items-start gap-3 rounded-lg bg-muted p-3 sm:p-4" data-testid="hub-announcement">
      <Icon aria-hidden className={`mt-0.5 size-4 shrink-0 ${announcement.tone === "warning" ? "text-warning-soft" : "text-info-soft"}`} />
      <div className="min-w-0 flex-1 space-y-1">
        <Badge variant={announcement.tone === "warning" ? "warning" : "info"}>{announcement.label}</Badge>
        <p className="text-sm font-medium wrap-anywhere">{announcement.title}</p>
        <p className="text-sm text-muted-foreground wrap-anywhere">{announcement.text}</p>
        {announcement.actionLabel && <Button type="button" variant="link" size="sm" className="h-auto px-0" onClick={onAction}>{announcement.actionLabel}</Button>}
      </div>
      <Button type="button" variant="ghost" size="icon-sm" aria-label="Закрити оголошення" onClick={onDismiss}><X /></Button>
    </section>
  );
}

export function WelcomeBanner({ viewer, announcement, categories, notify }: { viewer: HubViewer | null; announcement: HubAnnouncement | null; categories: readonly HubCategory[]; notify: (message: string) => void }) {
  const [dismissed, setDismissed] = useState(false);
  const notice = announcement && !dismissed ? announcement : null;

  return (
    <section aria-labelledby="hub-hero-title" className="flex flex-col gap-6 rounded-xl bg-card p-5 sm:p-6 lg:p-8" data-testid="hub-hero">
      <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0 max-w-2xl space-y-3">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">DSS Universe · Community Hub</p>
          <h1 id="hub-hero-title" className="font-heading text-2xl font-semibold tracking-tight wrap-anywhere sm:text-3xl">
            {viewer ? `Вітаємо, ${viewer.name}` : "Ласкаво просимо до Community Hub"}
          </h1>
          <p className="text-sm text-muted-foreground sm:text-base">
            Спільнота, що стоїть за чудовим програмним забезпеченням. Обговорюйте, діліться досвідом і розвивайтеся разом.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <CreateTopicDialog
              viewer={viewer}
              categories={categories}
              onSubmitted={(title) => notify(`Демонстрація: тему «${title}» не збережено`)}
              trigger={<Button type="button" size="lg"><Plus data-icon="inline-start" />{viewer ? "Створити тему" : "Увійти, щоб створити тему"}</Button>}
            />
            <Button type="button" variant="ghost" size="lg" onClick={() => notify("Правила спільноти (демонстрація)")}>Правила спільноти</Button>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-3">
          <AvatarGroup surface="card" members={[...onlineMembers]} label="Учасники онлайн" />
          <p className="text-sm text-muted-foreground">
            <span className="font-medium text-foreground">1,2 тис.</span> онлайн
          </p>
        </div>
      </div>
      {notice && <Notice announcement={notice} onDismiss={() => { setDismissed(true); notify("Оголошення закрито"); }} onAction={() => notify("Докладніше (демонстрація)")} />}
    </section>
  );
}
