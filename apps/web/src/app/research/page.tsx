import { BookOpen, FilePlus2, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getLocale } from "next-intl/server";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  loadResearchCatalog,
  loadResearchNavigation,
  loadResearchSearch,
  RESEARCH_CATALOG_PAGE_SIZE,
  RESEARCH_SEARCH_PAGE_SIZE,
} from "@/features/research/research-data";

export const metadata: Metadata = {
  title: "Research Lab | DSS Universe",
  description: "Дослідження, статті та спільна історія знань DSS Universe.",
};

type Props = {
  searchParams: Promise<{
    q?: string;
    page?: string;
    after?: string;
    category?: string;
    tag?: string;
    technology?: string;
  }>;
};

type NavigationEntry = Awaited<
  ReturnType<typeof loadResearchNavigation>
>[number];
type NavigationBranch = {
  entry: NavigationEntry;
  children: NavigationBranch[];
};

function navigationTree(
  entries: readonly NavigationEntry[],
): NavigationBranch[] {
  const byId = new Map(
    entries.map((entry) => [
      entry.id,
      { entry, children: [] as NavigationBranch[] },
    ]),
  );
  const roots: NavigationBranch[] = [];
  for (const branch of byId.values()) {
    const parent = branch.entry.parentId
      ? byId.get(branch.entry.parentId)
      : null;
    if (parent) parent.children.push(branch);
    else roots.push(branch);
  }
  return roots;
}

function navigationHref(entry: NavigationEntry, language: string): string {
  switch (entry.targetKind) {
    case "CATEGORY":
      return `/research?category=${encodeURIComponent(entry.targetId)}`;
    case "MANUAL":
      return `#manual-${encodeURIComponent(entry.targetId)}`;
    case "COLLECTION":
      return `#collection-${encodeURIComponent(entry.targetId)}`;
    default:
      return `/research/${encodeURIComponent(language)}/${encodeURIComponent(entry.slug)}`;
  }
}

function NavigationItems({
  branches,
  language,
}: {
  branches: readonly NavigationBranch[];
  language: string;
}) {
  return (
    <ul className="space-y-2 border-l border-border pl-4">
      {branches.map((branch) => (
        <li key={branch.entry.id}>
          <Link
            href={navigationHref(branch.entry, language)}
            className="text-sm text-link hover:underline"
          >
            {branch.entry.title || "Розділ"}
          </Link>
          {branch.children.length ? (
            <NavigationItems branches={branch.children} language={language} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default async function ResearchCatalogPage({ searchParams }: Props) {
  const { q, page, after, category, tag, technology } = await searchParams;
  const term = q?.trim() ?? "";
  const currentPage = Math.max(1, Number.parseInt(page ?? "1", 10) || 1);
  const language = await getLocale();
  const [viewer, result, navigation] = await Promise.all([
    loadSessionViewer(),
    term
      ? loadResearchSearch(term, currentPage).catch(() => null)
      : loadResearchCatalog(after, category, tag, technology).catch(() => null),
    term ? [] : loadResearchNavigation(language).catch(() => []),
  ]);
  const search = term
    ? (result as Awaited<ReturnType<typeof loadResearchSearch>>)
    : null;
  const catalog = !term
    ? (result as Awaited<ReturnType<typeof loadResearchCatalog>>)
    : null;
  const items = term ? (search?.items ?? []) : (catalog?.researchCatalog ?? []);
  const nextAfter = catalog?.researchCatalog.at(-1)?.id;
  const nextFilters = new URLSearchParams();
  if (category) nextFilters.set("category", category);
  if (tag) nextFilters.set("tag", tag);
  if (technology) nextFilters.set("technology", technology);
  if (nextAfter) nextFilters.set("after", nextAfter);
  const facetHref = (name: "category" | "tag" | "technology", id?: string) => {
    const filters = new URLSearchParams();
    if (category) filters.set("category", category);
    if (tag) filters.set("tag", tag);
    if (technology) filters.set("technology", technology);
    if (id) filters.set(name, id);
    else filters.delete(name);
    return `/research${filters.size ? `?${filters.toString()}` : ""}`;
  };

  return (
    <DssApplicationShell
      pageTitle={{ pathname: "/research", title: "Research Lab" }}
    >
      <div className="mx-auto max-w-6xl space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <p className="text-xs uppercase tracking-[0.2em] text-cyan-300">
              Research Lab
            </p>
            <h1 className="mt-2 text-3xl font-semibold sm:text-4xl">
              Бібліотека досліджень
            </h1>
            <p className="mt-2 max-w-2xl text-slate-400">
              Читайте прийняті статті, шукайте знання та працюйте над власними
              правками.
            </p>
          </div>
          {viewer ? (
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/research/drafts">Мої чернетки</Link>
              </Button>
              <Button asChild>
                <Link href="/research/new">
                  <FilePlus2 className="size-4" /> Нова стаття
                </Link>
              </Button>
            </div>
          ) : null}
        </header>

        <form
          action="/research"
          role="search"
          aria-label="Пошук Research Lab"
          className="flex flex-col gap-2 sm:flex-row"
        >
          <label htmlFor="research-search" className="sr-only">
            Пошук у Research Lab
          </label>
          <Input
            id="research-search"
            name="q"
            defaultValue={term}
            placeholder="Знайти статтю"
            className="min-w-0 flex-1"
          />
          <Button type="submit">
            <Search className="size-4" /> Пошук
          </Button>
        </form>

        {!term && catalog?.researchCategories.length ? (
          <section aria-label="Категорії" className="flex flex-wrap gap-2">
            <Link
              href={facetHref("category")}
              aria-current={!category ? "page" : undefined}
              className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
            >
              Усі
            </Link>
            {catalog.researchCategories.map((entry) => (
              <Link
                key={entry.id}
                href={facetHref("category", entry.id)}
                aria-current={category === entry.id ? "page" : undefined}
                className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
              >
                {entry.name}
              </Link>
            ))}
          </section>
        ) : null}

        {!term && catalog?.researchTags.length ? (
          <section aria-label="Теги" className="flex flex-wrap gap-2">
            <h2 className="w-full text-sm font-semibold">Теги</h2>
            <Link
              href={facetHref("tag")}
              aria-current={!tag ? "page" : undefined}
              className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
            >
              Усі
            </Link>
            {catalog.researchTags.map((entry) => (
              <Link
                key={entry.id}
                href={facetHref("tag", entry.id)}
                aria-current={tag === entry.id ? "page" : undefined}
                className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
              >
                #{entry.name}
              </Link>
            ))}
          </section>
        ) : null}

        {!term && catalog?.researchTechnologies.length ? (
          <section aria-label="Технології" className="flex flex-wrap gap-2">
            <h2 className="w-full text-sm font-semibold">Технології</h2>
            <Link
              href={facetHref("technology")}
              aria-current={!technology ? "page" : undefined}
              className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
            >
              Усі
            </Link>
            {catalog.researchTechnologies.map((entry) => (
              <Link
                key={entry.id}
                href={facetHref("technology", entry.id)}
                aria-current={technology === entry.id ? "page" : undefined}
                className="rounded-full border border-border px-3 py-1 text-sm text-link hover:bg-secondary"
              >
                {entry.name}
              </Link>
            ))}
          </section>
        ) : null}

        {!term &&
        catalog &&
        (catalog.researchManuals.length ||
          catalog.researchCollections.length) ? (
          <section
            aria-label="Структура Wiki"
            className="grid gap-4 md:grid-cols-2"
          >
            {catalog.researchManuals.map((manual) => (
              <div
                key={manual.id}
                id={`manual-${manual.id}`}
                className="rounded-xl border border-border bg-card p-5"
              >
                <h2 className="font-semibold">{manual.title}</h2>
                {manual.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {manual.description}
                  </p>
                ) : null}
                <ol className="mt-3 space-y-2">
                  {manual.chapters.map((chapter) => (
                    <li key={chapter.page.id}>
                      <Link
                        className="text-sm text-link hover:underline"
                        href={`/research/${encodeURIComponent(manual.language)}/${encodeURIComponent(chapter.page.slug)}`}
                      >
                        {chapter.page.title || "Сторінка"}
                      </Link>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
            {catalog.researchCollections.map((collection) => (
              <div
                key={collection.id}
                id={`collection-${collection.id}`}
                className="rounded-xl border border-border bg-card p-5"
              >
                <h2 className="font-semibold">{collection.title}</h2>
                {collection.description ? (
                  <p className="mt-1 text-sm text-muted-foreground">
                    {collection.description}
                  </p>
                ) : null}
                <ul className="mt-3 space-y-2">
                  {collection.items.map((item) => (
                    <li key={item.page.id}>
                      <Link
                        className="text-sm text-link hover:underline"
                        href={`/research/${encodeURIComponent(collection.language)}/${encodeURIComponent(item.page.slug)}`}
                      >
                        {item.page.title || "Сторінка"}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </section>
        ) : null}

        {!term && navigation.length ? (
          <nav
            aria-label="Навігація Wiki"
            className="rounded-xl border border-border bg-card p-5"
          >
            <h2 className="mb-3 text-xl font-semibold">Навігація Wiki</h2>
            <NavigationItems
              branches={navigationTree(navigation)}
              language={language}
            />
          </nav>
        ) : null}

        <section
          aria-label={term ? "Результати пошуку" : "Опубліковані статті"}
        >
          <div className="mb-4 flex items-baseline justify-between gap-3">
            <h2 className="text-xl font-semibold">
              {term ? `Результати для «${term}»` : "Опубліковані статті"}
            </h2>
            {search ? (
              <span className="text-sm text-slate-400">
                Знайдено: {search.total}
              </span>
            ) : null}
          </div>
          {result === null ? (
            <p
              role="alert"
              className="rounded-xl border border-rose-400/30 p-5 text-rose-200"
            >
              Не вдалося завантажити Research Lab. Спробуйте пізніше.
            </p>
          ) : items.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {items.map((item) => (
                <Link
                  key={item.id}
                  href={`/research/${encodeURIComponent(item.language)}/${encodeURIComponent(item.slug)}`}
                  className="rounded-2xl border border-white/10 bg-slate-950/60 p-5 transition hover:border-cyan-400/40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
                >
                  <BookOpen className="mb-3 size-5 text-cyan-300" aria-hidden />
                  <h3 className="text-lg font-semibold">{item.title}</h3>
                  <p className="mt-2 line-clamp-3 text-sm text-slate-400">
                    {"excerpt" in item ? item.excerpt : item.description}
                  </p>
                  <span className="mt-4 block text-xs text-slate-500">
                    {item.language.toUpperCase()}
                  </span>
                </Link>
              ))}
            </div>
          ) : (
            <p className="rounded-xl border border-dashed border-white/15 p-8 text-slate-400">
              {term
                ? "За цим запитом нічого не знайдено."
                : "Опублікованих статей поки немає."}
            </p>
          )}
          {term &&
          search &&
          currentPage * RESEARCH_SEARCH_PAGE_SIZE < search.total ? (
            <Link
              href={`/research?q=${encodeURIComponent(term)}&page=${currentPage + 1}`}
              className="mt-5 inline-block text-cyan-300 hover:underline"
            >
              Наступна сторінка
            </Link>
          ) : null}
          {!term && items.length === RESEARCH_CATALOG_PAGE_SIZE && nextAfter ? (
            <Link
              href={`/research?${nextFilters.toString()}`}
              className="mt-5 inline-block text-cyan-300 hover:underline"
            >
              Далі
            </Link>
          ) : null}
        </section>
      </div>
    </DssApplicationShell>
  );
}
