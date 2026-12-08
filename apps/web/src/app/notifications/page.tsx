import { Bell } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import {
  markAllNotificationsRead,
  markNotificationRead,
} from "@/features/notifications/notification-actions";
import { loadNotifications } from "@/features/notifications/notification-data";
import type { MyNotificationsQuery } from "@/gql/graphql";

export const metadata: Metadata = { title: "Сповіщення | DSS Universe" };
const PATH = "/notifications";
type Item = MyNotificationsQuery["myNotifications"]["items"][number];

const labels: Record<string, string> = {
  FORUM_MENTION: "Вас згадали на форумі",
  FORUM_SUBSCRIPTION: "Нове повідомлення у підписаній темі",
  RESEARCH_MENTION: "Вас згадали у Research Lab",
  RESEARCH_REVIEW: "Оновлення рецензії Research Lab",
  RESEARCH_SUBSCRIPTION: "Оновлення підписаної сторінки",
  COMMENT_MENTION: "Відповідь або згадка в коментарях",
  REPUTATION_CHANGE: "Змінилася ваша репутація",
  NEWS_EDITORIAL: "Оновлення редакційного процесу",
  FORUM_NEWS_LINK: "Нове обговорення новини",
  DIRECT_MESSAGE: "Нове приватне повідомлення",
};

function destination(item: Item) {
  if (item.privateConversationId)
    return `/messages/${encodeURIComponent(item.privateConversationId)}`;
  if (item.postId)
    return `/community/forum/posts/${encodeURIComponent(item.postId)}`;
  if (item.forumTopicId)
    return `/community/forum/topics/${encodeURIComponent(item.forumTopicId)}`;
  if (item.pageId && item.revisionId && item.kind === "RESEARCH_REVIEW")
    return `/research/review/${encodeURIComponent(item.pageId)}/${encodeURIComponent(item.revisionId)}`;
  if (item.pageId) return "/research";
  if (item.newsArticleId) return "/news";
  if (item.reputationEntryId) return "/settings/profile";
  return PATH;
}

export default async function NotificationsRoute({
  searchParams,
}: {
  searchParams: Promise<{ after?: string }>;
}) {
  if (!(await loadSessionViewer()))
    redirect(`/login?returnTo=${encodeURIComponent(PATH)}`);
  const list = await loadNotifications((await searchParams).after);

  return (
    <DssApplicationShell
      pageTitle={{ pathname: PATH, title: "Сповіщення" }}
      breadcrumbs={[{ label: "Сповіщення" }]}
    >
      <DesignScope revision="kanagawa">
        <main className="mx-auto max-w-3xl space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">Сповіщення</h1>
              <p className="text-sm text-muted-foreground" role="status">
                Непрочитаних: {list.unread}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary"
                href="/settings/profile#notifications"
              >
                Налаштування
              </Link>
              {list.unread > 0 ? (
                <form action={markAllNotificationsRead}>
                  <button
                    className="rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                    type="submit"
                  >
                    Позначити все прочитаним
                  </button>
                </form>
              ) : null}
            </div>
          </header>
          <section
            aria-label="Список сповіщень"
            className="overflow-hidden rounded-card border border-border bg-card"
          >
            {list.items.length === 0 ? (
              <div className="grid justify-items-center gap-2 p-10 text-center">
                <Bell
                  aria-hidden="true"
                  className="size-8 text-muted-foreground"
                />
                <p className="font-medium">Сповіщень поки немає</p>
                <p className="text-sm text-muted-foreground">
                  Нові події з’являться тут.
                </p>
              </div>
            ) : (
              <ul>
                {list.items.map((item) => (
                  <li
                    key={`${item.kind}:${item.id}`}
                    className={`flex flex-wrap items-center gap-3 border-b border-border p-4 last:border-b-0 ${item.readAt ? "" : "bg-secondary/60"}`}
                  >
                    <Link
                      href={destination(item)}
                      prefetch={false}
                      className="min-w-0 flex-1 rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
                    >
                      <span className="block font-medium">
                        {labels[item.kind] ?? "Нове сповіщення"}
                      </span>
                      <time
                        className="text-xs text-muted-foreground"
                        dateTime={String(item.at)}
                      >
                        {new Date(String(item.at)).toLocaleString("uk-UA")}
                      </time>
                    </Link>
                    {!item.readAt ? (
                      <form
                        action={markNotificationRead.bind(
                          null,
                          item.kind,
                          item.id,
                        )}
                      >
                        <button
                          type="submit"
                          className="rounded-md border border-border px-3 py-2 text-xs hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
                        >
                          Позначити прочитаним
                        </button>
                      </form>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}
          </section>
          {list.nextCursor ? (
            <Link
              className="inline-flex rounded-md border border-border px-4 py-2 text-sm hover:bg-secondary focus-visible:outline-2 focus-visible:outline-ring"
              href={`${PATH}?after=${encodeURIComponent(list.nextCursor)}`}
            >
              Старіші сповіщення
            </Link>
          ) : null}
        </main>
      </DesignScope>
    </DssApplicationShell>
  );
}
