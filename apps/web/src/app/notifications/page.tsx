/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Notifications
 * 📄 File: apps/web/src/app/notifications/page.tsx
 *
 * 🎯 Purpose:
 * The member's notifications. Only mentions so far (owner 2026-11-28).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { AtSign, ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { ForumAvatar } from "@/features/forum/forum-avatar";
import { forumWhen } from "@/features/forum/forum-format";
import { searchPage } from "@/features/forum/forum-search-model";
import { ForumStatePanel } from "@/features/forum/forum-states";
import { markAllMentionsRead } from "@/features/notifications/mention-actions";
import { loadMentions } from "@/features/notifications/mention-data";
import { MentionLink } from "@/features/notifications/mention-link";

export const metadata: Metadata = { title: "Сповіщення | DSS Universe" };

const PATH = "/notifications";

type Props = { searchParams: Promise<{ page?: string }> };

export default async function NotificationsRoute({ searchParams }: Props) {
  const requested = searchPage((await searchParams).page);
  if (!(await loadSessionViewer())) {
    redirect(`/login?returnTo=${encodeURIComponent(PATH)}`);
  }
  const list = await loadMentions(requested);
  const items = list?.items ?? [];
  const href = (page: number) => (page > 1 ? `${PATH}?page=${page}` : PATH);

  return (
    <DssApplicationShell
      pageTitle={{ pathname: PATH, title: "Сповіщення" }}
      breadcrumbs={[{ label: "Сповіщення" }]}
    >
      <DesignScope revision="kanagawa">
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Сповіщення
            </h1>
            <p className="text-sm text-muted-foreground" role="status">
              {list?.unread
                ? `Непрочитаних: ${list.unread}`
                : "Непрочитаних немає."}
            </p>
          </div>
          {list?.unread ? (
            <form action={markAllMentionsRead}>
              <button
                type="submit"
                className="h-10 rounded-md border border-border px-4 text-sm font-semibold text-foreground hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                Позначити все прочитаним
              </button>
            </form>
          ) : null}
        </header>

        <section
          aria-label="Згадки"
          className="overflow-hidden rounded-card border border-border bg-card"
        >
          {items.length === 0 ? (
            <ForumStatePanel icon={<AtSign />} title="Поки що тиша">
              Коли хтось згадає вас у повідомленні, це з’явиться тут.
            </ForumStatePanel>
          ) : (
            <ul>
              {items.map((item) => {
                const unread = !item.readAt;
                const name =
                  item.actor?.displayName || item.actor?.username || "Учасник";
                return (
                  <li
                    key={item.id}
                    className="border-b border-border last:border-b-0"
                  >
                    <MentionLink
                      id={item.id}
                      postId={item.postId}
                      unread={unread}
                      className={`flex gap-3 px-4 py-3 transition-colors motion-reduce:transition-none hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring focus-visible:outline-offset-[-2px] ${
                        unread ? "bg-secondary" : ""
                      }`}
                    >
                      <ForumAvatar
                        member={item.actor ?? null}
                        className="size-10 shrink-0 text-xs"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm break-words text-foreground">
                          <span className="font-semibold text-foreground">
                            {name}
                          </span>{" "}
                          — вас згадали у темі «{item.topicTitle}»
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          Повідомлення #{item.postNumber} ·{" "}
                          {forumWhen(item.createdAt)}
                        </span>
                      </span>
                      {unread ? (
                        <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-primary">
                          <span className="sr-only">Непрочитане</span>
                        </span>
                      ) : null}
                    </MentionLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {list && list.totalPages > 1 ? (
          <nav
            aria-label="Сторінки"
            className="flex items-center justify-center gap-2"
          >
            {list.page > 1 ? (
              <Link
                href={href(list.page - 1)}
                aria-label="Попередня сторінка"
                className="flex size-9 items-center justify-center rounded-md border border-border hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <span className="text-sm text-foreground">
              Сторінка {list.page} з {list.totalPages}
            </span>
            {list.page < list.totalPages ? (
              <Link
                href={href(list.page + 1)}
                aria-label="Наступна сторінка"
                className="flex size-9 items-center justify-center rounded-md border border-border hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
      </DesignScope>
    </DssApplicationShell>
  );
}
