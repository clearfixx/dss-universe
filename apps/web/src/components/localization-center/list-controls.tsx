import Link from "next/link";

/** GET filter forms and pagination for the registry and history tabs (LOC-04G G5). */

type Page = { page: number; total: number; pageSize: number };

function pageCount(p: Page): number {
  return Math.max(1, Math.ceil(p.total / p.pageSize));
}

function Pager({ base, params, page }: { base: string; params: Record<string, string>; page: Page }) {
  const pages = pageCount(page);
  const link = (target: number) => {
    const q = new URLSearchParams({ ...params, page: String(target) });
    return `${base}?${q.toString()}`;
  };
  return (
    <nav aria-label="Сторінки" className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">Сторінка {page.page} з {pages} · всього {page.total}</span>
      <span className="flex gap-2">
        {page.page > 1 ? <Link className="rounded-md border border-border px-3 py-1" href={link(page.page - 1)}>Назад</Link> : null}
        {page.page < pages ? <Link className="rounded-md border border-border px-3 py-1" href={link(page.page + 1)}>Далі</Link> : null}
      </span>
    </nav>
  );
}

export function RegistryControls({
  filters,
  page,
}: {
  filters: { search: string; namespace: string; origin: string; retired: boolean };
  page: Page;
}) {
  const base = "/command-deck/localization";
  const params: Record<string, string> = { tab: "registry", ...(filters.search ? { search: filters.search } : {}), ...(filters.namespace ? { namespace: filters.namespace } : {}), ...(filters.origin ? { origin: filters.origin } : {}), ...(filters.retired ? { retired: "1" } : {}) };
  return (
    <div className="space-y-4">
      <form method="get" className="grid gap-2 rounded-card border border-border bg-card p-4 md:grid-cols-3 xl:grid-cols-5">
        <input type="hidden" name="tab" value="registry" />
        <label className="flex flex-col gap-1 text-xs md:col-span-2">Пошук<input name="search" defaultValue={filters.search} maxLength={200} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="flex flex-col gap-1 text-xs">Простір імен<input name="namespace" defaultValue={filters.namespace} maxLength={80} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="flex flex-col gap-1 text-xs">Походження
          <select name="origin" defaultValue={filters.origin} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option value="">Усі</option>
            <option value="SYSTEM">SYSTEM</option>
            <option value="CUSTOM">CUSTOM</option>
          </select>
        </label>
        <div className="flex items-end gap-3">
          <label className="flex items-center gap-2 text-xs"><input type="checkbox" name="retired" value="1" defaultChecked={filters.retired} />Показати архівовані</label>
          <button type="submit" className="rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">Застосувати</button>
        </div>
      </form>
      <Pager base={base} params={params} page={page} />
    </div>
  );
}

export function HistoryControls({
  filters,
  page,
}: {
  filters: { keyCode: string; languageCode: string; action: string };
  page: Page;
}) {
  const base = "/command-deck/localization";
  const params: Record<string, string> = { tab: "history", ...(filters.keyCode ? { keyCode: filters.keyCode } : {}), ...(filters.languageCode ? { languageCode: filters.languageCode } : {}), ...(filters.action ? { action: filters.action } : {}) };
  return (
    <div className="space-y-4">
      <form method="get" className="grid gap-2 rounded-card border border-border bg-card p-4 md:grid-cols-4">
        <input type="hidden" name="tab" value="history" />
        <label className="flex flex-col gap-1 text-xs">Ключ (точно)<input name="keyCode" defaultValue={filters.keyCode} maxLength={200} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="flex flex-col gap-1 text-xs">Мова<input name="languageCode" defaultValue={filters.languageCode} maxLength={16} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm" /></label>
        <label className="flex flex-col gap-1 text-xs">Дія
          <select name="action" defaultValue={filters.action} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm">
            <option value="">Усі</option>
            <option value="CREATED">CREATED</option>
            <option value="UPDATED">UPDATED</option>
            <option value="REMOVED">REMOVED</option>
            <option value="KEY_REMOVED">KEY_REMOVED</option>
          </select>
        </label>
        <div className="flex items-end"><button type="submit" className="rounded-md bg-primary px-4 py-1.5 text-sm font-semibold text-primary-foreground">Застосувати</button></div>
      </form>
      <Pager base={base} params={params} page={page} />
    </div>
  );
}
