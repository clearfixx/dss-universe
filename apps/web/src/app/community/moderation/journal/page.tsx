/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/app/community/moderation/journal/page.tsx
 *
 * 🎯 Purpose:
 * Forum moderation journal (owner mockup «Журнал модерації»): counters,
 * filters, the event table and CSV export for the sections the viewer
 * moderates.
 *
 * ⚠️ Important:
 * Members and guests get the ordinary 404. «Користувачі» is offered only to
 * those who may read sanctions; the sanctions journal keeps its own page.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Download,
  List,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import {
  loadForumCategories,
  loadForumJournal,
  loadForumJournalSummary,
} from "@/features/forum/forum-data";
import {
  forumCount,
  forumMemberName,
  forumWhen,
} from "@/features/forum/forum-format";
import {
  JOURNAL_ACTIONS,
  JOURNAL_PAGE_SIZE,
  JOURNAL_PATH,
  JOURNAL_PERIODS,
  journalActionLabel,
  journalActor,
  journalDetails,
  journalFilters,
  journalObject,
  journalQuery,
  type JournalFilters,
} from "@/features/forum/forum-journal-model";
import { searchPage } from "@/features/forum/forum-search-model";
import { forumSectionNames } from "@/features/forum/forum-section-names";
import { ForumStatePanel } from "@/features/forum/forum-states";

type Props = {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export const metadata: Metadata = {
  title: "Журнал модерації | Спільнота",
  robots: { index: false },
};

const FIELD =
  "h-10 w-full rounded-lg border border-white/10 bg-card px-3 text-sm text-white focus:border-violet-400 focus:outline-none";
const KINDS = [
  { kind: "ALL", label: "Усі події" },
  { kind: "TOPICS", label: "Теми" },
  { kind: "POSTS", label: "Дописи" },
  { kind: "USERS", label: "Користувачі" },
  { kind: "SYSTEM", label: "Система" },
] as const;

export default async function ForumJournalRoute({ searchParams }: Props) {
  const query = await searchParams;
  const filters = journalFilters(query);
  const page = searchPage(
    typeof query.page === "string" ? query.page : undefined,
  );
  const [journal, summary, categories] = await Promise.all([
    loadForumJournal({ ...filters, page, limit: JOURNAL_PAGE_SIZE }),
    loadForumJournalSummary(),
    loadForumCategories(),
  ]);
  if (
    journal === "DENIED" ||
    summary === "DENIED" ||
    summary === "OUT_OF_SCOPE"
  ) {
    notFound();
  }
  const list = journal === "OUT_OF_SCOPE" ? null : journal;
  const { names, options } = forumSectionNames(categories);
  const pages = list
    ? Math.max(1, Math.ceil(list.total / JOURNAL_PAGE_SIZE))
    : 1;
  const href = (next: Partial<JournalFilters>, target = 1) =>
    `${JOURNAL_PATH}${journalQuery({ ...filters, ...next }, target)}`;
  const change = summary.previous30Days
    ? Math.round(
        ((summary.last30Days - summary.previous30Days) /
          summary.previous30Days) *
          100,
      )
    : null;
  const cards = [
    { label: "Усього подій", value: forumCount(summary.total), Icon: List },
    {
      label: "За 30 днів",
      value: forumCount(summary.last30Days),
      note: change === null ? null : `${change > 0 ? "+" : ""}${change}%`,
      Icon: CalendarDays,
    },
    {
      label: "Унікальних модераторів",
      value: String(summary.moderators.length),
      Icon: ShieldCheck,
    },
    {
      label: "Найчастіша дія",
      value: journalActionLabel(summary.topAction),
      Icon: TrendingUp,
    },
  ];
  const tab = (active: boolean) =>
    `inline-flex h-10 shrink-0 items-center rounded-lg border px-4 text-sm ${
      active
        ? "border-violet-500 bg-primary/20 font-semibold text-white"
        : "border-white/10 text-slate-300 hover:border-violet-400/60"
    }`;

  return (
    <DssApplicationShell
      pageTitle={{ pathname: JOURNAL_PATH, title: "Журнал модерації" }}
      breadcrumbs={[
        { href: "/community", label: "Спільнота" },
        { href: "/community/moderation", label: "Модерація" },
        { label: "Журнал модерації" },
      ]}
    >
      <div className="space-y-5">
        <header className="flex items-center gap-4">
          <span className="hidden size-14 items-center justify-center rounded-2xl bg-primary/25 text-violet-200 sm:flex">
            <ClipboardList className="size-7" aria-hidden="true" />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Журнал модерації
            </h1>
            <p className="text-sm text-slate-400">
              Історія модераторських дій на форумі у ваших розділах.
            </p>
          </div>
        </header>

        <nav
          aria-label="Вкладки журналу"
          className="flex gap-2 overflow-x-auto"
        >
          {KINDS.filter(
            ({ kind }) => kind !== "USERS" || summary.canViewPeople,
          ).map(({ kind, label }) => (
            <Link
              key={kind}
              href={href({ kind, action: null })}
              aria-current={filters.kind === kind ? "page" : undefined}
              className={tab(filters.kind === kind)}
            >
              {label}
            </Link>
          ))}
          <Link href="/community/moderation/sanctions" className={tab(false)}>
            Санкції
          </Link>
        </nav>

        <section
          aria-label="Лічильники"
          className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
        >
          {cards.map(({ label, value, note, Icon }) => (
            <div
              key={label}
              className="flex items-center gap-3 rounded-xl border border-white/[0.08] bg-card p-4"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-200">
                <Icon className="size-5" aria-hidden="true" />
              </span>
              <span className="min-w-0">
                <span className="block text-sm text-slate-400">{label}</span>
                <span className="flex flex-wrap items-baseline gap-2">
                  <span className="text-lg font-semibold">{value}</span>
                  {note ? (
                    <span className="text-xs text-slate-400">{note}</span>
                  ) : null}
                </span>
              </span>
            </div>
          ))}
        </section>

        <form
          action={JOURNAL_PATH}
          role="search"
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-[minmax(0,1fr)_12rem_12rem_11rem_11rem_auto]"
        >
          {filters.kind === "ALL" ? null : (
            <input type="hidden" name="kind" value={filters.kind} />
          )}
          <input
            type="search"
            name="q"
            aria-label="Пошук у журналі"
            placeholder="Пошук за назвою теми…"
            maxLength={100}
            defaultValue={filters.search ?? ""}
            className={FIELD}
          />
          <select
            name="action"
            aria-label="Дія"
            defaultValue={filters.action ?? ""}
            className={FIELD}
          >
            <option value="">Усі дії</option>
            {Object.entries(JOURNAL_ACTIONS).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <select
            name="moderator"
            aria-label="Модератор"
            defaultValue={filters.moderatorId ?? ""}
            className={FIELD}
          >
            <option value="">Усі модератори</option>
            {summary.moderators.map((member) => (
              <option key={member.id} value={member.id}>
                {forumMemberName(member)}
              </option>
            ))}
          </select>
          <select
            name="forum"
            aria-label="Розділ"
            defaultValue={filters.forumId ?? ""}
            className={FIELD}
          >
            <option value="">Усі розділи</option>
            {options.map((option) => (
              <option key={option.id} value={option.id}>
                {option.label}
              </option>
            ))}
          </select>
          <select
            name="days"
            aria-label="Період"
            defaultValue={filters.days ?? ""}
            className={FIELD}
          >
            <option value="">За весь час</option>
            {JOURNAL_PERIODS.map((days) => (
              <option key={days} value={days}>
                Останні {days} днів
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-violet-500"
          >
            Застосувати
          </button>
        </form>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-slate-400">
            Знайдено подій: {list?.total ?? 0}
          </p>
          {list?.total ? (
            <a
              href={`${JOURNAL_PATH}/export${journalQuery(filters)}`}
              download
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-violet-500/50 px-4 text-sm font-medium text-white hover:bg-violet-500/10"
            >
              <Download className="size-4" aria-hidden="true" />
              Експорт CSV
            </a>
          ) : null}
        </div>

        {!list || list.items.length === 0 ? (
          <div className="rounded-xl border border-white/[0.07] bg-card">
            <ForumStatePanel
              icon={<ClipboardList />}
              title={list ? "Записів немає" : "Немає доступу до розділу"}
            >
              {list
                ? "Змініть фільтри, щоб побачити інші події."
                : "Ви не модеруєте цей розділ."}
            </ForumStatePanel>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-white/[0.07] bg-card">
            <table className="w-full min-w-[46rem] text-left text-sm">
              <thead className="text-xs text-slate-400">
                <tr className="border-b border-white/[0.07]">
                  {["Дата і час", "Хто", "Дія", "Об’єкт", "Деталі"].map(
                    (label) => (
                      <th key={label} className="px-3 py-2.5 font-medium">
                        {label}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05]">
                {list.items.map((entry) => (
                  <tr key={entry.id} className="align-top">
                    <td className="px-3 py-3 whitespace-nowrap text-slate-400">
                      <time dateTime={String(entry.occurredAt)}>
                        {forumWhen(entry.occurredAt)}
                      </time>
                    </td>
                    <td className="px-3 py-3">
                      {entry.actor && !entry.automatic ? (
                        <Link
                          href={`/profile/${entry.actor.username}`}
                          className="text-violet-300 hover:underline"
                        >
                          {journalActor(entry)}
                        </Link>
                      ) : (
                        <span className="text-slate-400">
                          {journalActor(entry)}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3 text-white">
                      {journalActionLabel(entry.action)}
                    </td>
                    <td className="max-w-72 px-3 py-3 break-words">
                      <span className="block">
                        {entry.topicId ? (
                          <Link
                            href={`/community/forum/topics/${entry.topicId}`}
                            className="hover:underline"
                          >
                            {journalObject(entry, names)}
                          </Link>
                        ) : entry.subject ? (
                          <Link
                            href={`/profile/${entry.subject.username}`}
                            className="hover:underline"
                          >
                            {journalObject(entry, names)}
                          </Link>
                        ) : (
                          journalObject(entry, names)
                        )}
                      </span>
                      <span className="text-xs text-slate-500">
                        {(entry.forumId && names[entry.forumId]) || ""}
                      </span>
                    </td>
                    <td className="max-w-80 px-3 py-3 break-words text-slate-300">
                      {journalDetails(entry, names) || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {pages > 1 ? (
          <nav
            aria-label="Сторінки"
            className="flex items-center justify-center gap-2"
          >
            {page > 1 ? (
              <Link
                href={href({}, page - 1)}
                aria-label="Попередня сторінка"
                className="flex size-9 items-center justify-center rounded-lg border border-white/10 hover:border-violet-400"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <span className="text-sm text-slate-300">
              Сторінка {page} з {pages}
            </span>
            {page < pages ? (
              <Link
                href={href({}, page + 1)}
                aria-label="Наступна сторінка"
                className="flex size-9 items-center justify-center rounded-lg border border-white/10 hover:border-violet-400"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </DssApplicationShell>
  );
}
