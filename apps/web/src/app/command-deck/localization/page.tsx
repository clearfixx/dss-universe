/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/localization/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Локалізація (LOC-04G G3): Overview and Languages on real API
 * data. Other tabs are listed as not yet available, not faked.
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
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import {
  loadLocalizationLanguages,
  loadLocalizationOverview,
} from "@/features/localization-center/localization-center-data";
import type { LocalizationFailure } from "@/features/localization-center/localization-center-model";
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
] as const;

const LATER_TABS = ["Переклади", "Реєстр ключів", "Історія змін"] as const;

type TabId = (typeof TABS)[number]["id"];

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

function isTab(value: string | undefined): value is TabId {
  return TABS.some((tab) => tab.id === value);
}

export default async function CommandDeckLocalizationPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  if (!(await loadAdminCommandDeckAccess())) notFound();

  const { tab: rawTab } = await searchParams;
  const tab: TabId = isTab(rawTab) ? rawTab : "overview";

  const [overview, languages] = await Promise.all([
    loadLocalizationOverview(),
    loadLocalizationLanguages(),
  ]);

  if (!overview.ok) return unavailable(overview.failure);
  if (!languages.ok) return unavailable(languages.failure);

  const summary = summarizeLanguages(languages.data);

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
        {tab === "overview" ? (
          <LocalizationOverview counts={overview.data} summary={summary} />
        ) : (
          <LanguagesManager languages={languages.data} />
        )}
      </div>
    </CommandDeckFrame>
  );
}
