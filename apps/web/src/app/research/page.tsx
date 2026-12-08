import { BookOpen, FilePlus2, Search } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  loadResearchCatalog,
  loadResearchSearch,
  RESEARCH_CATALOG_PAGE_SIZE,
  RESEARCH_SEARCH_PAGE_SIZE,
} from "@/features/research/research-data";

export const metadata: Metadata = {
  title: "Research Lab | DSS Universe",
  description: "Дослідження, статті та спільна історія знань DSS Universe.",
};

type Props = {
  searchParams: Promise<{ q?: string; page?: string; after?: string }>;
};

export default async function ResearchCatalogPage({ searchParams }: Props) {
  const { q, page, after } = await searchParams;
  const term = q?.trim() ?? "";
  const currentPage = Math.max(1, Number.parseInt(page ?? "1", 10) || 1);
  const [viewer, result] = await Promise.all([
    loadSessionViewer(),
    term
      ? loadResearchSearch(term, currentPage).catch(() => null)
      : loadResearchCatalog(after).catch(() => null),
  ]);
  const search = term
    ? (result as Awaited<ReturnType<typeof loadResearchSearch>>)
    : null;
  const catalog = !term
    ? (result as Awaited<ReturnType<typeof loadResearchCatalog>>)
    : null;
  const items = term ? (search?.items ?? []) : (catalog?.researchCatalog ?? []);
  const nextAfter = catalog?.researchCatalog.at(-1)?.id;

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
            {catalog.researchCategories.map((category) => (
              <span
                key={category.id}
                className="rounded-full border border-white/10 px-3 py-1 text-sm text-slate-300"
              >
                {category.name}
              </span>
            ))}
          </section>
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
              href={`/research?after=${encodeURIComponent(nextAfter)}`}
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
