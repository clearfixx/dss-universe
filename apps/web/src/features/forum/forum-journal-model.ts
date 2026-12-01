/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-journal-model.ts
 *
 * 🎯 Purpose:
 * Pure rules of the moderation journal: action names, URL filters, entry
 * details and the CSV export.
 *
 * ⚠️ Important:
 * CSV cells that a spreadsheet would run as a formula are neutralised:
 * titles and reasons are written by members.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumJournalKind } from "@/gql/graphql";

import { forumMemberName, type ForumMemberName } from "./forum-format";
import { REMOVAL_LABELS } from "./forum-removal";

export const JOURNAL_PATH = "/community/moderation/journal";
export const JOURNAL_PAGE_SIZE = 20;

export const JOURNAL_ACTIONS: Readonly<Record<string, string>> = {
  post_hidden: "Приховано допис",
  post_deleted: "Видалено допис",
  post_restored: "Відновлено допис",
  post_purged: "Остаточно видалено допис",
  post_auto_hidden: "Автоприховано допис",
  post_reports_dismissed: "Скарги відхилено",
  posts_moved: "Перенесено дописи",
  vote_reversed: "Скасовано голос",
  submission_approved: "Схвалено з черги",
  submission_rejected: "Відхилено з черги",
  topic_trashed: "Тему перенесено в кошик",
  topic_restored: "Відновлено тему",
  topic_purged: "Остаточно видалено тему",
  topic_archived: "Тему архівовано",
  topic_unarchived: "Тему повернуто з архіву",
  topic_pinned: "Тему закріплено",
  topic_unpinned: "Тему відкріплено",
  topic_closed: "Тему закрито",
  topic_reopened: "Тему відкрито знову",
  topic_moved: "Переміщено тему",
  topic_split: "Розділено тему",
  topics_merged: "Об’єднано теми",
  curator_assigned: "Призначено куратора",
  curator_removed: "Знято куратора",
  answer_cleared: "Знято прийняту відповідь",
};

export function journalActionLabel(action: string | null | undefined): string {
  return action ? (JOURNAL_ACTIONS[action] ?? action) : "—";
}

export const JOURNAL_PERIODS = [7, 30, 90, 365] as const;

export type JournalFilters = Readonly<{
  kind: ForumJournalKind;
  action: string | null;
  moderatorId: string | null;
  forumId: string | null;
  days: number | null;
  search: string | null;
}>;

const ID = /^[0-9a-f-]{36}$/i;

/** Reads filters from the URL, ignoring anything unexpected. */
export function journalFilters(
  query: Readonly<Record<string, string | string[] | undefined>>,
): JournalFilters {
  const one = (key: string) =>
    typeof query[key] === "string" ? (query[key] as string).trim() : "";
  const kind = one("kind");
  const days = Number(one("days"));
  return {
    kind: kind === "TOPICS" || kind === "POSTS" ? kind : "ALL",
    action: Object.hasOwn(JOURNAL_ACTIONS, one("action"))
      ? one("action")
      : null,
    moderatorId: ID.test(one("moderator")) ? one("moderator") : null,
    forumId: ID.test(one("forum")) ? one("forum") : null,
    days: (JOURNAL_PERIODS as readonly number[]).includes(days) ? days : null,
    search: one("q").slice(0, 100) || null,
  };
}

export function journalQuery(filters: JournalFilters, page = 1): string {
  const params = new URLSearchParams();
  if (filters.kind !== "ALL") params.set("kind", filters.kind);
  if (filters.action) params.set("action", filters.action);
  if (filters.moderatorId) params.set("moderator", filters.moderatorId);
  if (filters.forumId) params.set("forum", filters.forumId);
  if (filters.days) params.set("days", String(filters.days));
  if (filters.search) params.set("q", filters.search);
  if (page > 1) params.set("page", String(page));
  const value = params.toString();
  return value ? `?${value}` : "";
}

export type JournalEntry = Readonly<{
  action: string;
  automatic: boolean;
  actor?: ForumMemberName | null;
  forumId: string;
  topicTitle?: string | null;
  postNumber?: number | null;
  reason?: string | null;
  comment?: string | null;
  fromForumId?: string | null;
  toForumId?: string | null;
  occurredAt: unknown;
}>;

export function journalActor(entry: JournalEntry): string {
  if (entry.automatic) return "Система";
  return entry.actor ? forumMemberName(entry.actor) : "Невідомо";
}

export function journalObject(entry: JournalEntry): string {
  const title = entry.topicTitle ? `«${entry.topicTitle}»` : "Нова тема";
  return entry.postNumber ? `#${entry.postNumber} у темі ${title}` : title;
}

export function journalDetails(
  entry: JournalEntry,
  sections: Readonly<Record<string, string>>,
): string {
  const parts: string[] = [];
  if (entry.fromForumId && entry.toForumId) {
    const name = (id: string) => sections[id] ?? "інший розділ";
    parts.push(`${name(entry.fromForumId)} → ${name(entry.toForumId)}`);
  }
  if (entry.reason) {
    const label = Object.hasOwn(REMOVAL_LABELS, entry.reason)
      ? REMOVAL_LABELS[entry.reason as keyof typeof REMOVAL_LABELS]
      : entry.reason;
    parts.push(`Причина: ${label}`);
  }
  if (entry.comment) parts.push(entry.comment);
  return parts.join(" · ");
}

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

/** UTF-8 with a BOM, so spreadsheets read Ukrainian correctly. */
export function journalCsv(
  entries: readonly JournalEntry[],
  sections: Readonly<Record<string, string>>,
): string {
  const rows = [
    ["Дата і час (UTC)", "Хто", "Дія", "Розділ", "Об’єкт", "Деталі"],
    ...entries.map((entry) => [
      new Date(String(entry.occurredAt)).toISOString(),
      journalActor(entry),
      journalActionLabel(entry.action),
      sections[entry.forumId] ?? "",
      journalObject(entry),
      journalDetails(entry, sections),
    ]),
  ];
  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
