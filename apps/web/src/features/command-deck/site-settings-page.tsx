"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/site-settings-page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Settings: setting groups as tabs (Загальні, Безпека,
 * Реєстрація, Системна пошта, …). The «Загальні» group holds the site
 * title, description, keywords, Open Graph, other SEO and the maintenance
 * mode card. Other groups are empty placeholders for now.
 *
 * ⚠️ Important:
 * Local draft only: there is no site-settings API yet, so the save button
 * stays disabled. The maintenance main switch is inactive.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  Globe,
  Search,
  Settings,
  Share2,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import {
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";

import { Textarea } from "@/components/ui/textarea";

import {
  Card,
  Tabs,
  Toggle,
  field,
} from "./community-hub-admin-kit";
import {
  SETTINGS_GROUPS,
  SITE_SETTINGS_LIMITS,
  defaultSiteSettings,
  parseKeywords,
  validateSiteSettings,
  type SettingsGroupId,
  type SiteSettingsDraft,
} from "./site-settings-model";

type Draft = SiteSettingsDraft;

export function SiteSettingsPage() {
  const [group, setGroup] = useState<SettingsGroupId>("general");
  const [draft, setDraft] = useState<Draft>(defaultSiteSettings);
  const errors = useMemo(() => validateSiteSettings(draft), [draft]);

  const tabs = SETTINGS_GROUPS.map(({ id, label }) => ({ id, label }));

  return (
    <>
      <header className="flex flex-wrap items-center gap-4">
        <span className="flex size-14 items-center justify-center rounded-card bg-primary/20 text-link">
          <Settings className="size-7" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h1 className="text-2xl font-bold">Налаштування</h1>
          <p className="text-sm text-muted-foreground">
            Загальні параметри сайту, SEO та режим технічних робіт.
          </p>
        </div>
        <button
          type="button"
          disabled
          title="Збереження буде підключено разом з API налаштувань"
          className="ml-auto rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-50"
        >
          Зберегти зміни
        </button>
      </header>

      <div className="mt-6">
        <Tabs
          tabs={tabs}
          active={group}
          onChange={(id) => setGroup(id as SettingsGroupId)}
        />
      </div>

      <div className="mt-5">
        {group === "general" ? (
          <GeneralGroup draft={draft} setDraft={setDraft} errors={errors} />
        ) : (
          <EmptyGroup
            label={SETTINGS_GROUPS.find(({ id }) => id === group)?.label ?? ""}
          />
        )}
      </div>
    </>
  );
}

function EmptyGroup({ label }: { label: string }) {
  return (
    <div className="rounded-card border border-dashed border-border bg-card p-8 text-center">
      <p className="font-semibold">{label}</p>
      <p className="mt-1 text-sm text-muted-foreground">
        Налаштування цієї групи ще не додано.
      </p>
    </div>
  );
}

type GeneralProps = {
  draft: Draft;
  setDraft: Dispatch<SetStateAction<Draft>>;
  errors: Record<string, string | undefined>;
};

function GeneralGroup({ draft, setDraft, errors }: GeneralProps) {
  const patch = <K extends keyof Draft>(key: K, value: Draft[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));
  const patchOg = (next: Partial<Draft["og"]>) =>
    setDraft((current) => ({ ...current, og: { ...current.og, ...next } }));
  const patchSeo = (next: Partial<Draft["seo"]>) =>
    setDraft((current) => ({ ...current, seo: { ...current.seo, ...next } }));
  const patchMaintenance = (next: Partial<Draft["maintenance"]>) =>
    setDraft((current) => ({
      ...current,
      maintenance: { ...current.maintenance, ...next },
    }));

  const keywordCount = parseKeywords(draft.keywords).length;

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card title="Основне" icon={<Icon Icon={Globe} />}>
        <div className="grid gap-4">
          <FieldBlock
            id="siteName"
            label="Назва сайту"
            hint="Відображається в title сторінок (у вкладці браузера)."
            error={errors.siteName}
            counter={[draft.siteName.length, SITE_SETTINGS_LIMITS.siteName]}
          >
            <input
              id="siteName"
              className={field}
              value={draft.siteName}
              maxLength={SITE_SETTINGS_LIMITS.siteName}
              onChange={(event) => patch("siteName", event.target.value)}
              aria-invalid={!!errors.siteName}
            />
          </FieldBlock>
          <FieldBlock
            id="description"
            label="Description"
            hint="Короткий опис сайту для пошукових систем і соцмереж."
            error={errors.description}
            counter={[draft.description.length, SITE_SETTINGS_LIMITS.description]}
          >
            <Textarea
              id="description"
              rows={3}
              value={draft.description}
              maxLength={SITE_SETTINGS_LIMITS.description}
              onChange={(event) => patch("description", event.target.value)}
              aria-invalid={!!errors.description}
            />
          </FieldBlock>
          <FieldBlock
            id="keywords"
            label="Keywords"
            hint={`Через кому. Розпізнано: ${keywordCount}.`}
            error={errors.keywords}
            counter={[draft.keywords.length, SITE_SETTINGS_LIMITS.keywords]}
          >
            <input
              id="keywords"
              className={field}
              value={draft.keywords}
              placeholder="новини, форум, розробка"
              maxLength={SITE_SETTINGS_LIMITS.keywords}
              onChange={(event) => patch("keywords", event.target.value)}
              aria-invalid={!!errors.keywords}
            />
          </FieldBlock>
        </div>
      </Card>

      <Card title="Open Graph" icon={<Icon Icon={Share2} />}>
        <div className="grid gap-4">
          <FieldBlock
            id="ogTitle"
            label="OG title"
            hint="Якщо порожньо, береться назва сайту."
            error={errors.ogTitle}
            counter={[draft.og.title.length, SITE_SETTINGS_LIMITS.ogTitle]}
          >
            <input
              id="ogTitle"
              className={field}
              value={draft.og.title}
              maxLength={SITE_SETTINGS_LIMITS.ogTitle}
              onChange={(event) => patchOg({ title: event.target.value })}
              aria-invalid={!!errors.ogTitle}
            />
          </FieldBlock>
          <FieldBlock
            id="ogDescription"
            label="OG description"
            error={errors.ogDescription}
            counter={[
              draft.og.description.length,
              SITE_SETTINGS_LIMITS.ogDescription,
            ]}
          >
            <Textarea
              id="ogDescription"
              rows={2}
              value={draft.og.description}
              maxLength={SITE_SETTINGS_LIMITS.ogDescription}
              onChange={(event) =>
                patchOg({ description: event.target.value })
              }
              aria-invalid={!!errors.ogDescription}
            />
          </FieldBlock>
          <FieldBlock
            id="ogImageUrl"
            label="OG image URL"
            hint="Рекомендовано 1200 × 630 px."
            error={errors.ogImageUrl}
          >
            <input
              id="ogImageUrl"
              className={field}
              value={draft.og.imageUrl}
              placeholder="https://"
              onChange={(event) => patchOg({ imageUrl: event.target.value })}
              aria-invalid={!!errors.ogImageUrl}
            />
          </FieldBlock>
          <div className="grid gap-4 sm:grid-cols-2">
            <FieldBlock id="ogType" label="OG type">
              <select
                id="ogType"
                className={field}
                value={draft.og.type}
                onChange={(event) =>
                  patchOg({ type: event.target.value as Draft["og"]["type"] })
                }
              >
                <option value="website">website</option>
                <option value="article">article</option>
              </select>
            </FieldBlock>
            <FieldBlock id="twitterCard" label="Twitter card">
              <select
                id="twitterCard"
                className={field}
                value={draft.og.twitterCard}
                onChange={(event) =>
                  patchOg({
                    twitterCard: event.target
                      .value as Draft["og"]["twitterCard"],
                  })
                }
              >
                <option value="summary_large_image">summary_large_image</option>
                <option value="summary">summary</option>
              </select>
            </FieldBlock>
          </div>
          <FieldBlock
            id="ogSiteName"
            label="OG site name"
            error={errors.ogSiteName}
            counter={[draft.og.siteName.length, SITE_SETTINGS_LIMITS.ogSiteName]}
          >
            <input
              id="ogSiteName"
              className={field}
              value={draft.og.siteName}
              maxLength={SITE_SETTINGS_LIMITS.ogSiteName}
              onChange={(event) => patchOg({ siteName: event.target.value })}
              aria-invalid={!!errors.ogSiteName}
            />
          </FieldBlock>
        </div>
      </Card>

      <Card title="Інші SEO-налаштування" icon={<Icon Icon={Search} />}>
        <div className="grid gap-4">
          <FieldBlock
            id="canonicalUrl"
            label="Канонічна адреса сайту"
            hint="Основна адреса для canonical-посилань."
            error={errors.canonicalUrl}
          >
            <input
              id="canonicalUrl"
              className={field}
              value={draft.seo.canonicalUrl}
              placeholder="https://dss-universe.example"
              onChange={(event) =>
                patchSeo({ canonicalUrl: event.target.value })
              }
              aria-invalid={!!errors.canonicalUrl}
            />
          </FieldBlock>
          <FieldBlock id="language" label="Мова сайту (lang)">
            <select
              id="language"
              className={field}
              value={draft.seo.language}
              onChange={(event) =>
                patchSeo({ language: event.target.value as Draft["seo"]["language"] })
              }
            >
              <option value="uk">Українська (uk)</option>
              <option value="en">English (en)</option>
            </select>
          </FieldBlock>
          <FieldBlock
            id="googleVerification"
            label="Код підтвердження Google Search Console"
            error={errors.googleVerification}
            counter={[
              draft.seo.googleVerification.length,
              SITE_SETTINGS_LIMITS.googleVerification,
            ]}
          >
            <input
              id="googleVerification"
              className={field}
              value={draft.seo.googleVerification}
              maxLength={SITE_SETTINGS_LIMITS.googleVerification}
              onChange={(event) =>
                patchSeo({ googleVerification: event.target.value })
              }
            />
          </FieldBlock>
          <div className="grid gap-1 sm:grid-cols-2">
            <Toggle
              label="Індексувати (index)"
              checked={draft.seo.robotsIndex}
              onChange={(next) => patchSeo({ robotsIndex: next })}
            />
            <Toggle
              label="Переходити за посиланнями (follow)"
              checked={draft.seo.robotsFollow}
              onChange={(next) => patchSeo({ robotsFollow: next })}
            />
            <Toggle
              label="Створювати sitemap.xml"
              checked={draft.seo.sitemap}
              onChange={(next) => patchSeo({ sitemap: next })}
            />
          </div>
        </div>
      </Card>

      <Card title="Технічні роботи" icon={<Icon Icon={Wrench} />}>
        <div className="grid gap-4">
          <Toggle
            label="Увімкнути режим технічних робіт (maintenance mode)"
            hint="Неактивно: буде доступно після підключення API."
            checked={draft.maintenance.enabled}
            onChange={(next) => patchMaintenance({ enabled: next })}
            disabled
          />
          <Toggle
            label="Увімкнути автоматично (інакше — вручну)"
            hint="Вимкнено: режим вмикають вручну."
            checked={draft.maintenance.automatic}
            onChange={(next) => patchMaintenance({ automatic: next })}
          />
          <FieldBlock
            id="scheduledAt"
            label="Автоматично увімкнути"
            hint="Дата і час, коли сайт перейде в режим технічних робіт."
            error={errors.scheduledAt}
          >
            <input
              id="scheduledAt"
              type="datetime-local"
              className={field}
              value={draft.maintenance.scheduledAt}
              disabled={!draft.maintenance.automatic}
              onChange={(event) =>
                patchMaintenance({ scheduledAt: event.target.value })
              }
              aria-invalid={!!errors.scheduledAt}
            />
          </FieldBlock>
          <FieldBlock
            id="maintenanceReason"
            label="Причина вимкнення сайту"
            hint="Показується відвідувачам на сторінці технічних робіт."
            error={errors.reason}
            counter={[
              draft.maintenance.reason.length,
              SITE_SETTINGS_LIMITS.maintenanceReason,
            ]}
          >
            <Textarea
              id="maintenanceReason"
              rows={3}
              value={draft.maintenance.reason}
              maxLength={SITE_SETTINGS_LIMITS.maintenanceReason}
              onChange={(event) =>
                patchMaintenance({ reason: event.target.value })
              }
              aria-invalid={!!errors.reason}
            />
          </FieldBlock>
        </div>
      </Card>
    </div>
  );
}

function Icon({ Icon: Glyph }: { Icon: LucideIcon }) {
  return (
    <span className="flex size-8 items-center justify-center rounded-card bg-secondary text-link">
      <Glyph className="size-4" aria-hidden="true" />
    </span>
  );
}

function FieldBlock({
  id,
  label,
  hint,
  error,
  counter,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  counter?: readonly [number, number];
  children: ReactNode;
}) {
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-foreground">
        {label}
      </label>
      {children}
      <div className="flex flex-wrap gap-x-3 text-xs">
        {error ? (
          <span role="alert" className="text-destructive">
            {error}
          </span>
        ) : hint ? (
          <span className="text-muted-foreground">{hint}</span>
        ) : null}
        {counter ? (
          <span className="ml-auto text-muted-foreground">
            {counter[0]} / {counter[1]}
          </span>
        ) : null}
      </div>
    </div>
  );
}
