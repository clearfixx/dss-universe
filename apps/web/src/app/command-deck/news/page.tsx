/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/news/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Новини: the editorial list with take-down, archive and author
 * change, and the entry points to categories and the newsroom editor.
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access. The API decides every
 * editorial right; a refusal is shown as an access message. No loading.tsx: it
 * would stream a 200 above a 404 route.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import {
  loadNewsAuthorLabels,
  loadNewsEditorialList,
} from "@/features/command-deck/command-deck-data";
import { NewsAdminList } from "@/features/command-deck/news-admin-list";
import { resolveNewsPage } from "@/features/command-deck/news-admin-model";
import { toForumError } from "@/features/forum/forum-errors";

export const metadata: Metadata = {
  title: "Новини | Command Deck",
};

const BREADCRUMBS = [
  { href: "/command-deck", label: "Command Deck" },
  { label: "Новини" },
];

/** GraphQL DateTime values arrive as ISO strings; the generated type leaves them untyped. */
function isoOrNull(value: unknown): string | null {
  return value == null ? null : String(value);
}

export default async function CommandDeckNewsPage({
  searchParams,
}: {
  searchParams: Promise<{ page?: string }>;
}) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const { page: rawPage } = await searchParams;
  const requested = Math.max(1, Number.parseInt(rawPage ?? "1", 10) || 1);

  let list: Awaited<ReturnType<typeof loadNewsEditorialList>>;
  try {
    list = await loadNewsEditorialList(requested);
  } catch (error) {
    const forbidden = toForumError(error).code === "ACCESS_DENIED";
    return (
      <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
        <section role="alert" className="rounded-card border border-border bg-card p-6">
          <h2 className="text-lg font-semibold">
            {forbidden ? "Недостатньо прав" : "Новини тимчасово недоступні"}
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            {forbidden
              ? "Редагувати новини в адмін-розділі можуть лише адміністратори з відповідним правом."
              : "Не вдалося завантажити список новин. Оновіть сторінку через хвилину."}
          </p>
        </section>
      </CommandDeckFrame>
    );
  }

  const { page, redirectTo } = resolveNewsPage(rawPage, list.totalPages);
  if (redirectTo !== null) redirect("/command-deck/news?page=" + redirectTo);

  const rows = list.items.map((article) => ({
    id: article.id,
    title: article.title,
    shortText: article.shortText,
    status: article.status,
    authorId: article.authorId,
    publishedAt: isoOrNull(article.publishedAt),
    displayPublishedAt: isoOrNull(article.displayPublishedAt),
    createdAt: String(article.createdAt),
  }));
  const authorLabels = await loadNewsAuthorLabels(rows.map(({ authorId }) => authorId));

  return (
    <CommandDeckFrame breadcrumbs={BREADCRUMBS}>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-bold">Новини</h1>
        <div className="ml-auto flex gap-3 text-sm">
          <Link href="/command-deck/news/categories" className="rounded-md border border-border px-3 py-2 hover:bg-secondary">
            Категорії
          </Link>
          <Link href="/newsroom/new" className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary/90">
            Нова новина
          </Link>
        </div>
      </header>
      <div className="mt-4">
        <NewsAdminList
          rows={rows}
          authorLabels={authorLabels}
          pageInfo={{ page, totalPages: list.totalPages, total: list.total }}
        />
      </div>
    </CommandDeckFrame>
  );
}
