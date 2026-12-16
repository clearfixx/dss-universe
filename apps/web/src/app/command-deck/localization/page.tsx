/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/localization/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Локалізація (LOC-04G G3–G4): Overview, Languages and the
 * Translation Workspace on real API data. Other tabs are listed as not yet
 * available, not faked.
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access. Every read goes
 * through the server transport with elevation and CSRF; the API decides rights.
 * Denied or failed loads show a typed message and no protected data.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { LanguagesManager } from "@/components/localization-center/languages-manager";
import { LocalizationOverview } from "@/components/localization-center/localization-overview";
import {
  TranslationWorkspace,
  type WorkspaceFilters,
} from "@/components/localization-center/translation-workspace";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import {
  loadLocalizationKeys,
  loadLocalizationLanguages,
  loadLocalizationOverview,
} from "@/features/localization-center/localization-center-data";
import type { LocalizationFailure, KeyView } from "@/features/localization-center/localization-center-model";
import { failureMessage } from "@/features/localization-center/localization-center-messages";
import { summarizeLanguages } from "@/features/localization-center/localization-overview-model";

export const metadata: Metadata = {
  title: "Локалізація | Command Deck",
};

const BREADCRUMBS = [
  { href: "/command-deck", label: "Command Deck" },
  { label: "Локалізація" },
];

const TABS = [
  { id: "overview", label: "Огляд" },
  { id: "languages", label: "Мови" },
  { id: "translations", label: "Переклади" },
] as const;

const LATER_TABS = ["Реєстр ключів", "Історія змін"] as const;

type TabId = (typeof TABS)[number]["id"];

type SearchParams = {
  tab?: string;
  locale?: string;
  search?: string;
  namespace?: string;
  origin?: string;
  status?: string;
  pageSize?: string;
  page?: string;
  key?: string;
};

function isTab(value: string | undefined): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

function unavailable(failure: LocalizationFailure) {
  return (
    <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
      <section role="alert" className="rounded-card border border-border bg-card p-6">
        <h1 className="text-lg font-semibold">Локалізація недоступна</h1>
        <p className="mt-2 text-sm text-muted-foreground">{failureMessage(failure)}</p>
      </section>
    </CommandDeckFrame>
  );
}

/** Keeps only the parameters the workspace understands; everything else is dropped. */
function workspaceFilters(params: SearchParams, targetCodes: string[]): WorkspaceFilters {
  const locale = targetCodes.includes(params.locale ?? "") ? (params.locale as string) : (targetCodes[0] ?? "");
  const origin = params.origin === "SYSTEM" || params.origin === "CUSTOM" ? params.origin : "";
  const status = params.status === "FRESH" || params.status === "STALE" || params.status === "MISSING" ? params.status : "";
  const pageSize = params.pageSize === "50" ? 50 : 20;
  const page = Math.max(1, Number.parseInt(params.page ?? "1", 10) || 1);
  return {
    locale,
    search: (params.search ?? "").slice(0, 200),
    namespace: (params.namespace ?? "").slice(0, 80),
    origin,
    status,
    pageSize,
    page,
    key: params.key ? params.key.slice(0, 200) : null,
  };
}

export default async function CommandDeckLocalizationPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>;
}) {
  if (!(await loadAdminCommandDeckAccess())) notFound();

  const params = await searchParams;
  const tab: TabId = isTab(params.tab) ? params.tab : "overview";

  const [overview, languages] = await Promise.all([
    loadLocalizationOverview(),
    loadLocalizationLanguages(),
  ]);

  if (!overview.ok) return unavailable(overview.failure);
  if (!languages.ok) return unavailable(languages.failure);

  const summary = summarizeLanguages(languages.data);
  const targetCodes = languages.data.filter((language) => !language.isPrimary).map((language) => language.code);

  let workspace: { filters: WorkspaceFilters; page: import("@/features/localization-center/localization-center-model").KeyPageView; selected: KeyView | null } | null = null;
  let workspaceFailure: LocalizationFailure | null = null;
  if (tab === "translations") {
    const filters = workspaceFilters(params, targetCodes);
    const listed = await loadLocalizationKeys({
      locale: filters.locale,
      search: filters.search || undefined,
      namespace: filters.namespace || undefined,
      origin: filters.origin || undefined,
      status: filters.status || undefined,
      page: filters.page,
      pageSize: filters.pageSize,
    });
    if (!listed.ok) {
      workspaceFailure = listed.failure;
    } else {
      let selected: KeyView | null = listed.data.items.find((item) => item.key === filters.key) ?? null;
      if (!selected && filters.key) {
        const exact = await loadLocalizationKeys({ search: filters.key, pageSize: 1 });
        if (exact.ok) selected = exact.data.items.find((item) => item.key === filters.key) ?? null;
      }
      workspace = { filters, page: listed.data, selected };
    }
  }

  return (
    <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Локалізація</h1>
      </header>

      <nav aria-label="Розділи локалізації" className="mt-4 flex flex-wrap gap-2 text-sm">
        {TABS.map((item) => (
          <Link
            key={item.id}
            href={`/command-deck/localization?tab=${item.id}`}
            aria-current={tab === item.id ? "page" : undefined}
            className={
              tab === item.id
                ? "rounded-md bg-primary px-3 py-2 font-semibold text-primary-foreground"
                : "rounded-md border border-border px-3 py-2 hover:bg-secondary"
            }
          >
            {item.label}
          </Link>
        ))}
        {LATER_TABS.map((label) => (
          <span
            key={label}
            aria-disabled="true"
            title="Буде доступно в наступних пакетах"
            className="cursor-not-allowed rounded-md border border-dashed border-border px-3 py-2 text-muted-foreground"
          >
            {label}
          </span>
        ))}
      </nav>

      <div className="mt-6">
        {tab === "overview" ? <LocalizationOverview counts={overview.data} summary={summary} /> : null}
        {tab === "languages" ? <LanguagesManager languages={languages.data} /> : null}
        {tab === "translations" ? (
          workspaceFailure ? (
            <section role="alert" className="rounded-card border border-border bg-card p-6">
              <p className="text-sm text-muted-foreground">{failureMessage(workspaceFailure)}</p>
            </section>
          ) : workspace && workspace.filters.locale ? (
            <TranslationWorkspace
              filters={workspace.filters}
              languages={languages.data}
              page={workspace.page}
              selected={workspace.selected}
            />
          ) : (
            <p className="text-sm text-muted-foreground">Немає цільових мов для перекладу. Спершу створіть мову.</p>
          )
        ) : null}
      </div>
    </CommandDeckFrame>
  );
}
