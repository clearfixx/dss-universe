/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/app/community/moderation/trash/page.tsx
 *
 * 🎯 Purpose:
 * Forum trash in the public moderator area (P1 B07, owner decision D7;
 * mockups «Кошик» / «Потік остаточного видалення»): trashed topics of the
 * sections the viewer moderates, search, section filter and restore.
 *
 * ⚠️ Important:
 * Members and guests get the ordinary 404. Tabs: trashed topics, deleted
 * replies and the log of erased content. The retention period is set in the
 * Command Deck by the platform owner and is off by default.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ChevronLeft, ChevronRight, Search, Trash2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import {
  FORUM_PAGE_SIZE,
  loadForumCategories,
  loadForumPurgedLog,
  loadForumTrash,
  loadForumTrashPosts,
  loadForumTrashRetention,
} from "@/features/forum/forum-data";
import { forumCount } from "@/features/forum/forum-format";
import {
  normalizeSearchTerm,
  searchPage,
} from "@/features/forum/forum-search-model";
import { ForumStatePanel } from "@/features/forum/forum-states";
import { retentionNote } from "@/features/forum/forum-retention";
import { ForumPurgedTable } from "@/features/forum/forum-purged-table";
import { ForumTrashPosts } from "@/features/forum/forum-trash-posts";
import { ForumTrashTable } from "@/features/forum/forum-trash-table";

type Props = {
  searchParams: Promise<{
    tab?: string;
    q?: string;
    forum?: string;
    page?: string;
  }>;
};

export const metadata: Metadata = {
  title: "Кошик | Модерація форуму",
  robots: { index: false },
};

const PATH = "/community/moderation/trash";

export default async function ForumTrashRoute({ searchParams }: Props) {
  const query = await searchParams;
  const search = normalizeSearchTerm(query.q);
  const forumId =
    typeof query.forum === "string" && query.forum ? query.forum : null;
  const page = searchPage(query.page);
  const tab =
    query.tab === "posts" || query.tab === "purged" ? query.tab : "topics";
  const filters = { page, forumId, search: search || null };
  // The counters need the first page of the other lists too.
  const first = { page: 1, forumId: null, search: null };
  const [trash, posts, purged, retention, categories] = await Promise.all([
    loadForumTrash(tab === "topics" ? filters : first),
    loadForumTrashPosts(tab === "posts" ? filters : first),
    loadForumPurgedLog(tab === "purged" ? page : 1),
    loadForumTrashRetention(),
    loadForumCategories(),
  ]);
  if (
    trash === "DENIED" ||
    posts === "DENIED" ||
    purged === "DENIED" ||
    retention === "DENIED" ||
    retention === "OUT_OF_SCOPE"
  ) {
    notFound();
  }

  const sections: Record<string, string> = {};
  const options: Array<{ id: string; label: string }> = [];
  for (const category of categories) {
    for (const forum of category.forums) {
      sections[forum.id] = forum.title;
      options.push({ id: forum.id, label: forum.title });
      for (const sub of forum.subforums) {
        sections[sub.id] = sub.title;
        options.push({ id: sub.id, label: `${forum.title} › ${sub.title}` });
      }
    }
  }
  const topicList = trash === "OUT_OF_SCOPE" ? null : trash;
  const postList = posts === "OUT_OF_SCOPE" ? null : posts;
  const purgedList = purged === "OUT_OF_SCOPE" ? null : purged;
  const list =
    tab === "posts" ? postList : tab === "purged" ? purgedList : topicList;
  const tabs = [
    { id: "topics", label: "Теми", total: topicList?.total },
    { id: "posts", label: "Дописи", total: postList?.total },
    { id: "purged", label: "Очищено", total: purgedList?.total },
  ] as const;
  const pages = list ? Math.max(1, Math.ceil(list.total / FORUM_PAGE_SIZE)) : 1;
  const href = (target: number) => {
    const params = new URLSearchParams();
    if (tab !== "topics") params.set("tab", tab);
    if (search) params.set("q", search);
    if (forumId) params.set("forum", forumId);
    if (target > 1) params.set("page", String(target));
    const value = params.toString();
    return value ? `${PATH}?${value}` : PATH;
  };
  const filtered = Boolean(search || forumId);

  return (
    <DssApplicationShell
      pageTitle={{ pathname: PATH, title: "Кошик" }}
      breadcrumbs={[
        { href: "/community", label: "Спільнота" },
        { href: "/community/moderation", label: "Модерація" },
        { label: "Кошик" },
      ]}
    >
      <DesignScope revision="kanagawa">
      <div className="space-y-5">
        <header className="flex items-center gap-4">
          <span className="hidden size-14 items-center justify-center rounded-2xl bg-primary/25 text-link sm:flex">
            <Trash2 className="size-7" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Кошик
            </h1>
            <p className="text-sm text-muted-foreground">
              Видалені теми та дописи ваших розділів. {retentionNote(retention)}
            </p>
          </div>
        </header>

        <nav
          aria-label="Кошик"
          className="flex items-center overflow-x-auto border-b border-border"
        >
          {tabs.map((item) => (
            <Link
              key={item.id}
              href={item.id === "topics" ? PATH : `${PATH}?tab=${item.id}`}
              aria-current={item.id === tab ? "page" : undefined}
              className={`relative inline-flex h-11 shrink-0 items-center gap-2 px-4 text-sm ${
                item.id === tab
                  ? "font-semibold text-white after:absolute after:inset-x-3 after:bottom-0 after:h-0.5 after:rounded-full after:bg-primary"
                  : "text-muted-foreground hover:text-white"
              }`}
            >
              {item.label}
              <span className="rounded-md bg-secondary px-1.5 text-xs">
                {forumCount(item.total ?? 0)}
              </span>
            </Link>
          ))}
          <Link
            href="/community/moderation/journal"
            className="ml-auto inline-flex h-11 shrink-0 items-center px-4 text-sm text-link hover:underline"
          >
            Журнал дій
          </Link>
        </nav>

        {tab === "purged" ? null : (
          <form
            action={PATH}
            role="search"
            className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_16rem_auto]"
          >
            {tab === "posts" ? (
              <input type="hidden" name="tab" value="posts" />
            ) : null}
            <label className="relative">
              <span className="sr-only">Пошук у кошику</span>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                name="q"
                defaultValue={search}
                maxLength={100}
                placeholder="Пошук у кошику…"
                className="h-10 w-full rounded-md border border-input bg-field pr-3 pl-9 text-sm text-white placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus:outline-none"
              />
            </label>
            <label>
              <span className="sr-only">Розділ</span>
              <select
                name="forum"
                defaultValue={forumId ?? ""}
                className="h-10 w-full rounded-md border border-input bg-field px-3 text-sm text-foreground focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/40 focus:outline-none"
              >
                <option value="">Усі розділи</option>
                {options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="submit"
              className="h-10 rounded-md bg-primary px-5 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
            >
              Застосувати
            </button>
          </form>
        )}

        {!list ? (
          <div className="rounded-card border border-border bg-card">
            <ForumStatePanel icon={<Trash2 />} title="Немає доступу до розділу">
              Ви не модеруєте цей розділ. Оберіть інший або «Усі розділи».
            </ForumStatePanel>
          </div>
        ) : list.items.length === 0 ? (
          <div className="rounded-card border border-border bg-card">
            <ForumStatePanel
              icon={<Trash2 />}
              title={
                filtered
                  ? "Нічого не знайдено"
                  : tab === "purged"
                    ? "Нічого не очищено"
                    : "Кошик порожній"
              }
            >
              {filtered
                ? "Змініть пошук або розділ."
                : tab === "purged"
                  ? "Тут з’являтиметься те, що видалено остаточно."
                  : tab === "posts"
                    ? "Видалені відповіді ваших розділів з’являться тут."
                    : "Видалені теми ваших розділів з’являться тут."}
            </ForumStatePanel>
          </div>
        ) : tab === "posts" && postList ? (
          <ForumTrashPosts
            items={postList.items}
            sections={sections}
            retention={retention}
          />
        ) : tab === "purged" && purgedList ? (
          <ForumPurgedTable items={purgedList.items} sections={sections} />
        ) : topicList ? (
          <ForumTrashTable
            items={topicList.items}
            sections={sections}
            retention={retention}
          />
        ) : null}

        {list && pages > 1 ? (
          <nav
            aria-label="Сторінки"
            className="flex items-center justify-center gap-2"
          >
            {page > 1 ? (
              <Link
                href={href(page - 1)}
                aria-label="Попередня сторінка"
                className="flex size-9 items-center justify-center rounded-md border border-border hover:bg-secondary"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <span className="text-sm text-foreground">
              Сторінка {page} з {pages}
            </span>
            {page < pages ? (
              <Link
                href={href(page + 1)}
                aria-label="Наступна сторінка"
                className="flex size-9 items-center justify-center rounded-md border border-border hover:bg-secondary"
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
