"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-admin-list.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Новини: every News article with its status, date and author,
 * and the editorial actions Unpublish, Archive and Change author.
 *
 * ⚠️ Important:
 * Destructive actions take two steps (confirm or cancel). Each result is shown:
 * a refusal from the API is never hidden. Edit opens the newsroom editor.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import type { NewsArticleStatus } from "@/gql/graphql";

import { field } from "./community-hub-admin-kit";
import {
  archiveNewsArticle,
  changeNewsAuthor,
  unpublishNewsArticle,
} from "./news-admin-actions";
import {
  NEWS_STATUS_LABEL,
  newsListDate,
  newsRowActions,
} from "./news-admin-model";

export type NewsAdminRow = Readonly<{
  id: string;
  title: string;
  shortText: string;
  status: NewsArticleStatus;
  authorId: string;
  publishedAt: string | null;
  displayPublishedAt: string | null;
  createdAt: string;
}>;

type Pending = Readonly<{ id: string; action: "unpublish" | "archive" | "author" }> | null;

export function NewsAdminList({
  rows,
  authors,
  pageInfo,
}: {
  rows: readonly NewsAdminRow[];
  authors: ReadonlyArray<{ id: string; label: string }>;
  pageInfo: Readonly<{ page: number; totalPages: number; total: number }>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Pending>(null);
  const [authorId, setAuthorId] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const labelOf = new Map(authors.map(({ id, label }) => [id, label]));

  function run(action: () => Promise<{ ok: boolean; error?: { message: string } }>, done: string) {
    setMessage(null);
    setError(null);
    start(async () => {
      const result = await action();
      if (!result.ok) {
        setError(result.error?.message ?? "Дію не виконано.");
        return;
      }
      setConfirm(null);
      setMessage(done);
      router.refresh();
    });
  }

  if (rows.length === 0)
    return (
      <p className="rounded-card border border-border bg-card p-6 text-sm text-muted-foreground">
        Новин ще немає. Створіть першу в редакторі новин.
      </p>
    );

  return (
    <section className="space-y-3">
      {message ? <p role="status" className="text-sm text-success">{message}</p> : null}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <ul className="divide-y divide-border rounded-card border border-border bg-card">
        {rows.map((row) => {
          const actions = newsRowActions(row.status);
          const isConfirming = confirm?.id === row.id;
          return (
            <li key={row.id} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{row.title}</p>
                  <p className="line-clamp-2 text-sm text-muted-foreground">{row.shortText}</p>
                  <p className="mt-1 flex flex-wrap gap-3 text-xs text-muted-foreground">
                    <span>{NEWS_STATUS_LABEL[row.status]}</span>
                    <time dateTime={newsListDate(row)}>{new Date(newsListDate(row)).toLocaleDateString("uk-UA")}</time>
                    <span>{labelOf.get(row.authorId) ?? "Автор недоступний"}</span>
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 text-sm">
                  <Link href={`/newsroom/${row.id}`} className="rounded-md px-2 py-1 text-link hover:underline">
                    Редагувати
                  </Link>
                  {actions.unpublish ? (
                    <Button type="button" variant="outline" size="sm" disabled={pending}
                      onClick={() => setConfirm({ id: row.id, action: "unpublish" })}>
                      Зняти з публікації
                    </Button>
                  ) : null}
                  {actions.archive ? (
                    <Button type="button" variant="destructive" size="sm" disabled={pending}
                      onClick={() => setConfirm({ id: row.id, action: "archive" })}>
                      Архівувати
                    </Button>
                  ) : null}
                  {actions.changeAuthor ? (
                    <Button type="button" variant="ghost" size="sm" disabled={pending}
                      onClick={() => {
                        setAuthorId(row.authorId);
                        setConfirm({ id: row.id, action: "author" });
                      }}>
                      Змінити автора
                    </Button>
                  ) : null}
                </div>
              </div>

              {isConfirming && confirm ? (
                <div role="group" aria-label="Підтвердження дії" className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-secondary p-3 text-sm">
                  {confirm.action === "unpublish" ? (
                    <>
                      <span>Стаття повернеться на модерацію і зникне з сайту.</span>
                      <Button type="button" size="sm" disabled={pending}
                        onClick={() => run(() => unpublishNewsArticle(row.id), "Статтю знято з публікації.")}>
                        Підтвердити
                      </Button>
                    </>
                  ) : null}
                  {confirm.action === "archive" ? (
                    <>
                      <span>Архівована стаття зникає з сайту. Відновлення — лише адміністратором.</span>
                      <Button type="button" variant="destructive" size="sm" disabled={pending}
                        onClick={() => run(() => archiveNewsArticle(row.id), "Статтю архівовано.")}>
                        Архівувати
                      </Button>
                    </>
                  ) : null}
                  {confirm.action === "author" ? (
                    <>
                      <label className="flex items-center gap-2">
                        <span>Автор</span>
                        <select className={field} value={authorId} onChange={(e) => setAuthorId(e.target.value)}>
                          {authors.map(({ id, label }) => (
                            <option key={id} value={id}>{label}</option>
                          ))}
                        </select>
                      </label>
                      <Button type="button" size="sm" disabled={pending || !authorId || authorId === row.authorId}
                        onClick={() => run(() => changeNewsAuthor(row.id, authorId), "Автора змінено.")}>
                        Зберегти автора
                      </Button>
                    </>
                  ) : null}
                  <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm(null)}>
                    Скасувати
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        Сторінка {pageInfo.page} з {Math.max(pageInfo.totalPages, 1)} · усього {pageInfo.total}
      </p>
    </section>
  );
}
