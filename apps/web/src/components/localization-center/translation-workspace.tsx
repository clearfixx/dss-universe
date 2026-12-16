import type { KeyPageView, KeyView, LanguageView } from "@/features/localization-center/localization-center-model";

import { GuardedForm, GuardedLink } from "./dirty-guard";
import { TranslationEditor } from "./translation-editor";

export type WorkspaceFilters = {
  locale: string;
  search: string;
  namespace: string;
  origin: "" | "SYSTEM" | "CUSTOM";
  status: "" | "FRESH" | "STALE" | "MISSING";
  pageSize: 20 | 50;
  page: number;
  key: string | null;
};

const STATUS_LABELS: Record<string, string> = {
  FRESH: "Актуальний",
  STALE: "Застарілий",
  MISSING: "Немає",
};

function href(filters: WorkspaceFilters, patch: Partial<WorkspaceFilters>): string {
  const merged = { ...filters, ...patch };
  const params = new URLSearchParams({ tab: "translations", locale: merged.locale });
  if (merged.search) params.set("search", merged.search);
  if (merged.namespace) params.set("namespace", merged.namespace);
  if (merged.origin) params.set("origin", merged.origin);
  if (merged.status) params.set("status", merged.status);
  params.set("pageSize", String(merged.pageSize));
  params.set("page", String(merged.page));
  if (merged.key) params.set("key", merged.key);
  return `/command-deck/localization?${params.toString()}`;
}

function translationFor(key: KeyView, locale: string) {
  return key.translations.find((translation) => translation.locale === locale) ?? null;
}

export function TranslationWorkspace({
  filters,
  languages,
  page,
  selected,
}: {
  filters: WorkspaceFilters;
  languages: LanguageView[];
  page: KeyPageView;
  selected: KeyView | null;
}) {
  const totalPages = Math.max(1, Math.ceil(page.total / page.pageSize));
  const targets = languages.filter((language) => !language.isPrimary);

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_420px]">
      <div className="min-w-0 space-y-4">
        <GuardedForm method="get" className="grid gap-2 rounded-card border border-border bg-card p-4 md:grid-cols-6">
          <input type="hidden" name="tab" value="translations" />
          <label className="flex flex-col gap-1 text-xs">
            Мова
            <select name="locale" defaultValue={filters.locale} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              {targets.map((language) => (
                <option key={language.code} value={language.code}>{language.name}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs md:col-span-2">
            Пошук
            <input name="search" defaultValue={filters.search} maxLength={200} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Простір імен
            <input name="namespace" defaultValue={filters.namespace} maxLength={80} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" />
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Походження
            <select name="origin" defaultValue={filters.origin} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              <option value="">Усі</option>
              <option value="SYSTEM">SYSTEM</option>
              <option value="CUSTOM">CUSTOM</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs">
            Статус
            <select name="status" defaultValue={filters.status} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
              <option value="">Усі</option>
              <option value="FRESH">Актуальний</option>
              <option value="STALE">Застарілий</option>
              <option value="MISSING">Немає</option>
            </select>
          </label>
          <div className="flex items-end gap-2 md:col-span-6">
            <button type="submit" className="rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">Застосувати</button>
            <label className="flex items-center gap-2 text-xs">
              Рядків
              <select name="pageSize" defaultValue={String(filters.pageSize)} className="rounded-md border border-border bg-background px-2 py-1 text-sm">
                <option value="20">20</option>
                <option value="50">50</option>
              </select>
            </label>
          </div>
        </GuardedForm>

        <div className="overflow-x-auto rounded-card border border-border bg-card">
          <table className="w-full text-left text-sm">
            <caption className="sr-only">Ключі та переклади</caption>
            <thead className="bg-muted text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2">Ключ</th>
                <th scope="col" className="px-3 py-2">Джерело (uk)</th>
                <th scope="col" className="px-3 py-2">Переклад</th>
                <th scope="col" className="px-3 py-2">Статус</th>
              </tr>
            </thead>
            <tbody>
              {page.items.length === 0 ? (
                <tr><td colSpan={4} className="px-3 py-6 text-center text-muted-foreground">Нічого не знайдено за цими фільтрами.</td></tr>
              ) : (
                page.items.map((item) => {
                  const translation = translationFor(item, filters.locale);
                  const active = selected?.key === item.key;
                  return (
                    <tr key={item.key} className={active ? "bg-secondary" : "border-t border-border"}>
                      <td className="px-3 py-2">
                        <GuardedLink href={href(filters, { key: item.key })} className="font-mono text-xs underline-offset-2 hover:underline" aria-current={active ? "true" : undefined}>
                          {item.key}
                        </GuardedLink>
                      </td>
                      <td className="max-w-[240px] truncate px-3 py-2">{item.sourceUk}</td>
                      <td className="max-w-[240px] truncate px-3 py-2">{translation?.value ?? "—"}</td>
                      <td className="px-3 py-2 text-xs">{STATUS_LABELS[item.selectedStatus ?? ""] ?? "—"}</td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <nav aria-label="Сторінки" className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Сторінка {page.page} з {totalPages} · всього {page.total}
          </span>
          <span className="flex gap-2">
            {page.page > 1 ? <GuardedLink className="rounded-md border border-border px-3 py-1" href={href(filters, { page: page.page - 1, key: null })}>Назад</GuardedLink> : null}
            {page.page < totalPages ? <GuardedLink className="rounded-md border border-border px-3 py-1" href={href(filters, { page: page.page + 1, key: null })}>Далі</GuardedLink> : null}
          </span>
        </nav>
        <p className="text-xs text-muted-foreground">
          Місця використання ключа недоступні: індекс використання ще не реалізовано.
        </p>
      </div>

      <aside className="rounded-card border border-border bg-card p-5 xl:sticky xl:top-6 xl:self-start">
        {selected ? (
          <TranslationEditor key={`${selected.key}:${filters.locale}`} locale={filters.locale} keyRecord={selected} />
        ) : (
          <p className="text-sm text-muted-foreground">Оберіть ключ у таблиці, щоб редагувати переклад.</p>
        )}
      </aside>
    </div>
  );
}
