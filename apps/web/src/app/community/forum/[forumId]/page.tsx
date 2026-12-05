/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/app/community/forum/[forumId]/page.tsx
 *
 * 🎯 Purpose:
 * Forum section page after the owner mockup "Форум Next.js": header with
 * counters and moderators, its subforums as their own block, section tabs, sort pills, pinned block, the topic table and
 * pagination; aside with the section description, status filters, tags
 * and related sections.
 *
 * ⚠️ Important:
 * Hidden or missing forums render 404 (the API decides visibility). All
 * controls are plain links, so the page works without client JavaScript.
 * Mockup parts without an API yet (follow a section, type filter, filter
 * counts, member count, rules page) are left out or marked "скоро".
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  FileText,
  Flame,
  MessageSquareText,
  Pin,
  Plus,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { ReactNode } from "react";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { SectionQuickControls } from "@/features/command-deck/section-quick-controls";
import {
  ForumSectionBadges,
  isReadOnlySection,
} from "@/features/forum/forum-section-badges";
import { QuickSettingsButton } from "@/features/command-deck/quick-settings-button";
import { loadSessionViewer } from "@/features/auth/session-data";
import { ForumStatePanel } from "@/features/forum/forum-states";
import {
  ForumBulkProvider,
  ForumBulkToolbar,
  ForumTopicSlot,
} from "@/features/forum/forum-bulk-actions";
import { ForumMySubmissions } from "@/features/forum/forum-my-submissions";
import { loadMySubmissions } from "@/features/forum/forum-premoderation-actions";
import { ForumTopicRow } from "@/features/forum/forum-topic-row";
import { ForumTopicRowMenu } from "@/features/forum/forum-topic-row-menu";
import {
  FORUM_PAGE_SIZE,
  loadForumCategories,
  loadForumSectionState,
  loadForumTags,
  loadForumTopics,
} from "@/features/forum/forum-data";
import { forumCount, forumPlural } from "@/features/forum/forum-format";
import { sectionPaths, sectionTotals } from "@/features/forum/forum-tree-model";
import { ForumSectionIcon } from "@/features/forum/forum-section-icon";
import {
  ForumModeratorLine,
  ForumSectionList,
} from "@/features/forum/forum-section-list";
import { ForumFollowButton } from "@/features/forum/forum-topic-controls";
import type {
  ForumTopicFilter,
  ForumTopicKind,
  ForumTopicScope,
  ForumTopicSort,
} from "@/gql/graphql";

type Props = {
  params: Promise<{ forumId: string }>;
  searchParams: Promise<{
    sort?: string;
    filter?: string;
    tag?: string;
    scope?: string;
    page?: string;
    type?: string;
  }>;
};

const SORTS: ReadonlyArray<{ id: ForumTopicSort; label: string }> = [
  { id: "LAST_ACTIVITY", label: "Остання активність" },
  { id: "HOT", label: "Гарячі" },
  { id: "NEW", label: "Нові" },
  { id: "TOP", label: "Найкращі" },
];
const FILTERS: ReadonlyArray<{
  id: ForumTopicFilter;
  label: string;
  signedIn?: boolean;
}> = [
  { id: "ALL", label: "Усі теми" },
  { id: "UNSOLVED", label: "Без прийнятої відповіді" },
  { id: "NO_REPLIES", label: "Без відповідей" },
  { id: "MINE", label: "Мої теми", signedIn: true },
];
const TOPICS = ["тема", "теми", "тем"] as const;
const REPLIES = ["відповідь", "відповіді", "відповідей"] as const;
const MEMBERS = ["учасник", "учасники", "учасників"] as const;

const pick = <T extends string>(
  value: string | undefined,
  allowed: readonly T[],
  fallback: T,
): T => (allowed.includes(value as T) ? (value as T) : fallback);

async function findForum(forumId: string) {
  const categories = await loadForumCategories();
  for (const category of categories) {
    for (const forum of category.forums) {
      if (forum.id === forumId) return { category, forum, parent: null };
      const sub = forum.subforums.find((item) => item.id === forumId);
      if (sub) return { category, forum: sub, parent: forum };
    }
  }
  return null;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const found = await findForum((await params).forumId);
  return {
    title: found
      ? `${found.forum.title} | Форум DSS Universe`
      : "Розділ не знайдено | DSS Universe",
  };
}

function FilterLink({
  href,
  active,
  label,
  count,
}: {
  href: string;
  active: boolean;
  label: string;
  count?: number | null;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className="flex items-center gap-2.5 rounded-md px-1.5 py-1.5 text-sm text-foreground hover:bg-secondary"
    >
      <span
        aria-hidden="true"
        className={`flex size-4 shrink-0 items-center justify-center rounded border ${
          active ? "border-violet-500 bg-violet-600" : "border-border"
        }`}
      >
        {active ? <span className="size-1.5 rounded-full bg-white" /> : null}
      </span>
      <span className="flex-1">{label}</span>
      {count != null ? (
        <span className="text-xs text-muted-foreground">{forumCount(count)}</span>
      ) : null}
    </Link>
  );
}

export default async function ForumSectionRoute({
  params,
  searchParams,
}: Props) {
  const { forumId } = await params;
  const query = await searchParams;
  const found = await findForum(forumId);
  if (!found) notFound();
  const { category, forum, parent } = found;

  const viewer = await loadSessionViewer();
  const administers = viewer
    ? Boolean(await loadAdminCommandDeckAccess())
    : false;
  const sort = pick(
    query.sort,
    SORTS.map((s) => s.id),
    "LAST_ACTIVITY",
  );
  const filter = pick(
    query.filter,
    FILTERS.filter((f) => !f.signedIn || viewer).map((f) => f.id),
    "ALL",
  );
  const scope = pick<ForumTopicScope>(
    query.scope,
    ["ACTIVE", "ARCHIVED"],
    "ACTIVE",
  );
  const page = Math.max(1, Number(query.page) || 1);
  const kind = pick<ForumTopicKind | "ALL">(
    query.type,
    ["QUESTION", "DISCUSSION"],
    "ALL",
  );
  const [list, tags, state] = await Promise.all([
    loadForumTopics({
      forumId,
      sort,
      filter,
      scope,
      tagSlug: query.tag ?? null,
      kind: kind === "ALL" ? null : kind,
      page,
    }),
    loadForumTags(forumId),
    loadForumSectionState(forumId),
  ]);
  if (!list) notFound();

  const path = `/community/forum/${forumId}`;
  const href = (change: Record<string, string | number | null>) => {
    const next = new URLSearchParams();
    const merged = {
      sort,
      filter,
      scope,
      tag: query.tag ?? null,
      type: kind,
      page,
      ...change,
    };
    if (merged.sort !== "LAST_ACTIVITY") next.set("sort", String(merged.sort));
    if (merged.filter !== "ALL") next.set("filter", String(merged.filter));
    if (merged.scope !== "ACTIVE") next.set("scope", String(merged.scope));
    if (merged.tag) next.set("tag", String(merged.tag));
    if (merged.type !== "ALL") next.set("type", String(merged.type));
    if (Number(merged.page) > 1) next.set("page", String(merged.page));
    const qs = next.toString();
    return qs ? `${path}?${qs}` : path;
  };
  const pages = Math.max(1, Math.ceil(list.total / FORUM_PAGE_SIZE));
  const subforums = "subforums" in forum ? forum.subforums : [];
  const siblings = (parent ? parent.subforums : category.forums).filter(
    (item) => item.id !== forum.id,
  );
  const pinned = list.items.filter((topic) => topic.pinned);
  const regular = list.items.filter((topic) => !topic.pinned);
  // Moderators manage topics straight from the list; others get no menu.
  const moveTargets = list.items.some((item) => item.viewerAbilities.moderate)
    ? sectionPaths(await loadForumCategories()).map((item) => ({
        id: item.section.id,
        title: item.parent
          ? `${item.parent.title} › ${item.section.title}`
          : item.section.title,
        category: item.category.title,
      }))
    : [];
  const manageable = list.items.filter(
    (topic) => topic.viewerAbilities.moderate && !topic.mergedIntoTopicId,
  );
  const topicMenu = (topic: (typeof list.items)[number]) =>
    manageable.includes(topic) ? (
      <ForumTopicSlot topicId={topic.id} title={topic.title}>
        <ForumTopicRowMenu
          topic={topic}
          abilities={topic.viewerAbilities}
          forums={moveTargets}
          path={href({})}
        />
      </ForumTopicSlot>
    ) : null;
  const mayStartTopic =
    forum.allowTopics ||
    administers ||
    manageable.length > 0 ||
    forum.moderators.some((member) => member.id === viewer?.id);
  const activeTags = tags.filter((tag) => tag.active);
  const filtered =
    filter !== "ALL" ||
    scope !== "ACTIVE" ||
    kind !== "ALL" ||
    Boolean(query.tag);
  // The counter switch also hides the numbers next to the filters.
  const facets = forum.showCounts ? (state?.forumTopicFacets ?? null) : null;
  // The same totals as the section's row on the hub: subforums included.
  const totals = sectionTotals(forum, subforums);
  const statusCount: Record<ForumTopicFilter, number | null | undefined> = {
    ALL: facets?.total,
    UNSOLVED: facets?.unsolved,
    NO_REPLIES: facets?.noReplies,
    MINE: facets?.mine,
  };

  const pill = (active: boolean) =>
    `inline-flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition ${
      active
        ? "bg-violet-600 text-white"
        : "bg-secondary text-foreground hover:bg-secondary hover:text-white"
    }`;
  const tabClass =
    "relative inline-flex h-11 shrink-0 items-center px-3 text-sm";
  const pageLink = (n: number, label: ReactNode, current = false) => (
    <Link
      key={`${n}-${String(label)}`}
      href={href({ page: n })}
      aria-current={current ? "page" : undefined}
      className={`flex size-9 items-center justify-center rounded-md text-sm ${
        current
          ? "bg-primary font-semibold text-primary-foreground"
          : "text-foreground hover:bg-secondary"
      }`}
    >
      {label}
    </Link>
  );
  const shown = Array.from({ length: pages }, (_, index) => index + 1).filter(
    (n) => n === 1 || n === pages || Math.abs(n - page) <= 2,
  );

  return (
    <DssApplicationShell
      pageTitle={{ pathname: path, title: forum.title }}
      breadcrumbs={[
        { href: "/community", label: "Спільнота" },
        { href: `/community?category=${category.id}`, label: category.title },
        ...(parent
          ? [{ href: `/community/forum/${parent.id}`, label: parent.title }]
          : []),
        { label: forum.title },
      ]}
    >
      <DesignScope revision="kanagawa">
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-4">
          {parent ? (
            <div className="space-y-2">
              <Link
                href={`/community/forum/${parent.id}`}
                className="inline-flex items-center gap-1 text-sm text-link hover:text-link"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
                Підфорум розділу «{parent.title}»
              </Link>
              {parent.subforums.length > 1 ? (
                <nav
                  aria-label="Підфоруми розділу"
                  className="flex flex-wrap gap-1.5"
                >
                  {parent.subforums.map((item) => (
                    <Link
                      key={item.id}
                      href={`/community/forum/${item.id}`}
                      aria-current={item.id === forum.id ? "page" : undefined}
                      className={`rounded-md border px-2.5 py-1 text-xs ${
                        item.id === forum.id
                          ? "border-violet-500 bg-violet-600 text-white"
                          : "border-border text-foreground hover:border-border"
                      }`}
                    >
                      {item.title}
                    </Link>
                  ))}
                </nav>
              ) : null}
            </div>
          ) : null}
          <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
            <div className="flex min-w-0 flex-1 basis-80 items-center gap-4">
              <ForumSectionIcon slug={forum.slug} className="size-14" />
              <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                  {forum.title} <ForumSectionBadges section={forum} />
                </h1>
                {forum.description ? (
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    {forum.description}
                  </p>
                ) : null}
                <ForumModeratorLine
                  members={[
                    ...new Map(
                      [
                        ...forum.moderators,
                        ...(parent?.moderators ?? []),
                        ...category.moderators,
                      ].map((member) => [member.id, member]),
                    ).values(),
                  ]}
                  emptyText="Модераторів немає"
                  className="mt-1.5"
                />
              </div>
            </div>
            <dl className="flex gap-5">
              {(forum.showCounts
                ? ([
                    [MessageSquareText, totals.counts?.topics ?? 0, TOPICS],
                    [FileText, totals.counts?.replies ?? 0, REPLIES],
                    ...(facets
                      ? ([[Users, facets.participants, MEMBERS]] as const)
                      : []),
                  ] as const)
                : []
              ).map(([Icon, value, forms]) => (
                <div key={forms[0]} className="flex items-center gap-2">
                  <Icon className="size-5 text-muted-foreground" aria-hidden="true" />
                  <div className="flex flex-col-reverse">
                    <dt className="text-xs text-muted-foreground">
                      {forumPlural(value, forms)}
                    </dt>
                    <dd className="text-lg leading-tight font-bold">
                      {forumCount(value)}
                    </dd>
                  </div>
                </div>
              ))}
            </dl>
            {administers ? (
              <SectionQuickControls
                forumId={forumId}
                title={forum.title}
                readOnly={isReadOnlySection(forum)}
              />
            ) : null}
            {administers ? (
              <QuickSettingsButton
                target={{ kind: "forum", id: forumId }}
                name={forum.title}
              />
            ) : null}
            {viewer && !mayStartTopic ? null : viewer ? (
              <Link
                href={`/community/forum/new?forum=${forumId}`}
                className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
              >
                <Plus className="size-4" aria-hidden="true" />
                Створити тему
              </Link>
            ) : (
              <Link
                href={`/login?returnTo=${encodeURIComponent(path)}`}
                className="inline-flex h-10 items-center rounded-md border border-border px-4 text-sm font-semibold text-white hover:border-border"
              >
                Увійти, щоб писати
              </Link>
            )}
          </header>

          {viewer ? (
            <ForumMySubmissions
              items={(await loadMySubmissions({ forumId })) ?? []}
            />
          ) : null}

          {subforums.length ? (
            <section
              aria-labelledby="subforums-title"
              className="overflow-hidden rounded-card border border-border bg-card"
            >
              <h2
                id="subforums-title"
                className="border-b border-violet-500/30 bg-violet-500/10 px-4 py-2.5 font-semibold"
              >
                Підфоруми
              </h2>
              <ForumSectionList
                sections={subforums}
                controls={
                  administers
                    ? (section) => (
                        <SectionQuickControls
                          forumId={section.id}
                          title={section.title}
                          readOnly={isReadOnlySection(section)}
                        />
                      )
                    : undefined
                }
              />
            </section>
          ) : null}

          {subforums.length ? (
            <h2 className="pt-1 text-lg font-semibold">Теми розділу</h2>
          ) : null}

          <nav
            aria-label="Розділ"
            className="flex overflow-x-auto border-b border-border"
          >
            <Link
              href={path}
              aria-current="page"
              className={`${tabClass} font-semibold text-white after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full after:bg-violet-500`}
            >
              Теми
            </Link>
            {["Про розділ", "Правила"].map((label) => (
              <a
                key={label}
                href="#"
                title="Скоро"
                aria-disabled="true"
                className={`${tabClass} cursor-default text-muted-foreground`}
              >
                {label}
              </a>
            ))}
            <span className="ml-auto flex items-center pb-1.5 pl-3">
              <ForumFollowButton
                forumId={forumId}
                followed={state?.forumFollowed ?? false}
                signedIn={Boolean(viewer)}
                path={path}
              />
            </span>
          </nav>

          <div className="flex flex-wrap items-center gap-2">
            <nav
              aria-label="Сортування"
              className="-mx-1 flex w-full gap-2 overflow-x-auto px-1 pb-1 sm:mx-0 sm:w-auto sm:flex-wrap sm:overflow-visible sm:px-0 sm:pb-0"
            >
              {SORTS.map((item) => (
                <Link
                  key={item.id}
                  href={href({ sort: item.id, page: 1 })}
                  aria-current={item.id === sort ? "page" : undefined}
                  className={`${pill(item.id === sort)} shrink-0 whitespace-nowrap`}
                >
                  {item.label}
                  {item.id === "HOT" ? (
                    <Flame
                      className="size-4 text-orange-400"
                      aria-hidden="true"
                    />
                  ) : null}
                </Link>
              ))}
            </nav>
            <Link
              href={href({
                scope: scope === "ARCHIVED" ? "ACTIVE" : "ARCHIVED",
                page: 1,
              })}
              aria-current={scope === "ARCHIVED" ? "page" : undefined}
              className={`ml-auto ${pill(scope === "ARCHIVED")}`}
            >
              <Archive className="size-4" aria-hidden="true" />
              Архів
            </Link>
          </div>

          {/* A new page of results starts with nothing selected. */}
          <ForumBulkProvider
            key={href({})}
            topics={manageable.map(({ id, title, state, pinned }) => ({
              id,
              title,
              state,
              pinned,
            }))}
          >
            <ForumBulkToolbar forums={moveTargets} forumId={forumId} />

            {pinned.length ? (
              <section
                aria-labelledby="pinned-topics"
                className="overflow-hidden rounded-card border border-violet-500/30 bg-violet-950/30"
              >
                <h2
                  id="pinned-topics"
                  className="flex items-center gap-2 border-b border-violet-500/20 bg-violet-500/10 px-4 py-2.5 text-sm font-semibold"
                >
                  <Pin className="size-4 text-link" aria-hidden="true" />
                  Закріплені теми
                  <span className="rounded-md bg-secondary px-1.5 text-xs">
                    {pinned.length}
                  </span>
                </h2>
                <ul>
                  {pinned.map((topic) => (
                    <ForumTopicRow
                      key={topic.id}
                      topic={topic}
                      menu={topicMenu(topic)}
                    />
                  ))}
                </ul>
              </section>
            ) : null}

            <section
              aria-label="Теми"
              className="overflow-hidden rounded-card border border-border bg-card"
            >
              {regular.length === 0 && !pinned.length && !filtered ? (
                <ForumStatePanel
                  icon={<MessageSquareText />}
                  title="У цьому розділі ще немає тем"
                  actions={
                    viewer ? (
                      <Link
                        href={`/community/forum/new?forum=${forumId}`}
                        className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground hover:bg-primary/90"
                      >
                        <Plus className="size-4" aria-hidden="true" />
                        Створити тему
                      </Link>
                    ) : null
                  }
                >
                  Стань першим, хто створить обговорення та запустить дискусію.
                </ForumStatePanel>
              ) : regular.length === 0 ? (
                <p className="p-8 text-center text-sm text-muted-foreground">
                  {pinned.length
                    ? "Інших тем на цій сторінці немає."
                    : "Тем за цими умовами не знайдено."}
                </p>
              ) : (
                <ul>
                  {regular.map((topic) => (
                    <ForumTopicRow
                      key={topic.id}
                      topic={topic}
                      menu={topicMenu(topic)}
                    />
                  ))}
                </ul>
              )}
              {list.total > 0 ? (
                <nav
                  aria-label="Сторінки"
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-border px-4 py-2.5 text-sm"
                >
                  <span className="text-muted-foreground">
                    Показано {(page - 1) * FORUM_PAGE_SIZE + 1}–
                    {Math.min(page * FORUM_PAGE_SIZE, list.total)} з{" "}
                    {list.total} {forumPlural(list.total, TOPICS)}
                  </span>
                  {pages > 1 ? (
                    <span className="flex items-center gap-1">
                      {page > 1
                        ? pageLink(
                            page - 1,
                            <ChevronLeft
                              className="size-4"
                              aria-label="Попередня"
                            />,
                          )
                        : null}
                      {shown.map((n, index) => (
                        <span key={n} className="flex items-center gap-1">
                          {index > 0 && n - shown[index - 1] > 1 ? (
                            <span className="px-1 text-muted-foreground">…</span>
                          ) : null}
                          {pageLink(n, n, n === page)}
                        </span>
                      ))}
                      {page < pages
                        ? pageLink(
                            page + 1,
                            <ChevronRight
                              className="size-4"
                              aria-label="Наступна"
                            />,
                          )
                        : null}
                    </span>
                  ) : null}
                </nav>
              ) : null}
            </section>
          </ForumBulkProvider>
        </div>

        <aside className="min-w-0 space-y-4">
          <section className="rounded-card border border-border bg-card p-4">
            <h2 className="font-semibold">Про розділ</h2>
            <p className="mt-2 text-sm text-foreground">
              {forum.description || "Опис розділу ще не додано."}
            </p>
            <p className="mt-3 text-xs text-muted-foreground">
              Категорія:{" "}
              <Link
                href={`/community?category=${category.id}`}
                className="text-link hover:text-link"
              >
                {category.title}
              </Link>
            </p>
          </section>

          <section className="rounded-card border border-border bg-card p-4">
            <div className="flex items-center">
              <h2 className="font-semibold">Фільтри</h2>
              {filtered ? (
                <Link
                  href={href({
                    filter: "ALL",
                    scope: "ACTIVE",
                    tag: null,
                    type: "ALL",
                    page: 1,
                  })}
                  className="ml-auto text-xs text-link hover:text-link"
                >
                  Скинути
                </Link>
              ) : null}
            </div>
            <h3 className="mt-3 text-xs font-medium text-muted-foreground">
              Тип теми
            </h3>
            <ul className="mt-1.5 space-y-0.5">
              {(
                [
                  ["ALL", "Усі типи", facets?.total],
                  ["QUESTION", "Питання", facets?.questions],
                  ["DISCUSSION", "Обговорення", facets?.discussions],
                ] as const
              ).map(([id, label, count]) => (
                <li key={id}>
                  <FilterLink
                    href={href({ type: id, page: 1 })}
                    active={kind === id}
                    label={label}
                    count={count}
                  />
                </li>
              ))}
            </ul>
            <h3 className="mt-3 text-xs font-medium text-muted-foreground">Статус</h3>
            <ul className="mt-1.5 space-y-0.5">
              {FILTERS.filter((item) => !item.signedIn || viewer).map(
                (item) => (
                  <li key={item.id}>
                    <FilterLink
                      href={href({ filter: item.id, scope: "ACTIVE", page: 1 })}
                      active={item.id === filter && scope === "ACTIVE"}
                      label={item.label}
                      count={statusCount[item.id]}
                    />
                  </li>
                ),
              )}
              <li>
                <FilterLink
                  href={href({ filter: "ALL", scope: "ARCHIVED", page: 1 })}
                  active={scope === "ARCHIVED"}
                  label="Архівні"
                  count={facets?.archived}
                />
              </li>
            </ul>
          </section>

          {activeTags.length ? (
            <section className="rounded-card border border-border bg-card p-4">
              <h2 className="font-semibold">Теги розділу</h2>
              <ul className="mt-3 flex flex-wrap gap-1.5">
                {activeTags.map((tag) => {
                  const active = query.tag === tag.slug;
                  return (
                    <li key={tag.id}>
                      <Link
                        href={href({ tag: active ? null : tag.slug, page: 1 })}
                        aria-current={active ? "true" : undefined}
                        className={`inline-flex rounded-md px-2 py-1 text-xs ${
                          active
                            ? "bg-violet-600 text-white"
                            : "bg-secondary text-foreground hover:bg-secondary"
                        }`}
                      >
                        #{tag.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </section>
          ) : null}

          {siblings.length ? (
            <section className="rounded-card border border-border bg-card p-2">
              <h2 className="px-2 pt-2 pb-1 font-semibold">
                {parent ? "Інші підфоруми" : "Інші розділи категорії"}
              </h2>
              <ul>
                {siblings.slice(0, 4).map((item) => (
                  <li key={item.id}>
                    <Link
                      href={`/community/forum/${item.id}`}
                      className="flex min-w-0 items-center gap-3 rounded-md px-2 py-2 hover:bg-secondary"
                    >
                      <ForumSectionIcon slug={item.slug} className="size-9" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium">
                          {item.title}
                        </span>
                        {item.description ? (
                          <span className="block truncate text-xs text-muted-foreground">
                            {item.description}
                          </span>
                        ) : null}
                      </span>
                      <ChevronRight
                        className="size-4 shrink-0 text-muted-foreground"
                        aria-hidden="true"
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
      </DesignScope>
    </DssApplicationShell>
  );
}
