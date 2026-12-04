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
 * the editorial actions Unpublish, Archive and Change author, and page navigation.
 *
 * ⚠️ Important:
 * Destructive actions take two steps. The author is chosen in a dialog with the
 * async picker. Each result is shown; a refusal from the API is never hidden.
 * Pages are real URLs (?page=), so reloads and back navigation keep the place.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { NewsPagination } from "@/features/news/news-pagination";
import type { NewsArticleStatus } from "@/gql/graphql";

import type { NewsAuthorChoice } from "./news-author-actions";
import { NewsAuthorPicker } from "./news-author-picker";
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

type Confirm = Readonly<{ id: string; action: "unpublish" | "archive" }>;
type Result = Readonly<{ ok: true; message: string }> | Readonly<{ ok: false; message: string }>;

export function NewsAdminList({
  rows,
  authorLabels,
  pageInfo,
}: {
  rows: readonly NewsAdminRow[];
  authorLabels: Readonly<Record<string, string>>;
  pageInfo: Readonly<{ page: number; totalPages: number; total: number }>;
}) {
  const router = useRouter();
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [authorFor, setAuthorFor] = useState<NewsAdminRow | null>(null);
  const [choice, setChoice] = useState<NewsAuthorChoice | null>(null);
  const [notice, setNotice] = useState<Result | null>(null);
  const [pending, start] = useTransition();

  function label(authorId: string) {
    return authorLabels[authorId] ?? "Автор недоступний";
  }

  function run(work: () => Promise<{ ok: boolean; error?: { message: string } }>, done: string, after?: () => void) {
    setNotice(null);
    start(async () => {
      const result = await work();
      if (!result.ok) {
        setNotice({ ok: false, message: result.error?.message ?? "Дію не виконано." });
        return;
      }
      setConfirm(null);
      after?.();
      setNotice({ ok: true, message: done });
      router.refresh();
    });
  }

  function goToPage(page: number) {
    router.push(`/command-deck/news?page=${page}`);
  }

  if (rows.length === 0)
    return (
      <p className="rounded-card border border-border bg-card p-6 text-sm text-muted-foreground">
        Новин ще немає. Створіть першу в редакторі новин.
      </p>
    );

  return (
    <section className="space-y-3">
      {notice ? (
        <p role={notice.ok ? "status" : "alert"} className={notice.ok ? "text-sm text-success" : "text-sm text-danger"}>
          {notice.message}
        </p>
      ) : null}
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
                    <span>{label(row.authorId)}</span>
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
                        setChoice(null);
                        setAuthorFor(row);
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
                  ) : (
                    <>
                      <span>Архівована стаття зникає з сайту. Відновлення — лише адміністратором.</span>
                      <Button type="button" variant="destructive" size="sm" disabled={pending}
                        onClick={() => run(() => archiveNewsArticle(row.id), "Статтю архівовано.")}>
                        Архівувати
                      </Button>
                    </>
                  )}
                  <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => setConfirm(null)}>
                    Скасувати
                  </Button>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <NewsPagination
        mode="PAGES"
        totalPages={pageInfo.totalPages}
        activePages={[pageInfo.page]}
        canLoadMore={false}
        onPageChange={goToPage}
        onLoadMore={() => undefined}
        noun="сторінку"
      />

      <Dialog open={authorFor !== null} onOpenChange={(open) => !open && !pending && setAuthorFor(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Змінити автора</DialogTitle>
            <DialogDescription>
              Оберіть користувача з пошуку. Зміна записується в журнал аудиту.
            </DialogDescription>
          </DialogHeader>
          {authorFor ? (
            <NewsAuthorPicker
              current={{ id: authorFor.authorId, label: label(authorFor.authorId) }}
              onSelect={setChoice}
              disabled={pending}
            />
          ) : null}
          {choice ? (
            <p className="text-sm">
              Новий автор: <strong>{choice.displayName ?? choice.username}</strong> (@{choice.username})
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="ghost" disabled={pending} onClick={() => setAuthorFor(null)}>
              Скасувати
            </Button>
            <Button
              type="button"
              disabled={pending || !choice || !authorFor || choice.id === authorFor.authorId}
              onClick={() => {
                if (!authorFor || !choice) return;
                const articleId = authorFor.id;
                const authorId = choice.id;
                run(
                  () => changeNewsAuthor(articleId, authorId),
                  "Автора змінено.",
                  () => setAuthorFor(null),
                );
              }}
            >
              Зберегти автора
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
}
