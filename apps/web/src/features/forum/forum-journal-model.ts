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
  sanction_issued: "Видано санкцію",
  sanction_revoked: "Скасовано санкцію",
  ban_issued: "Видано бан",
  ban_lifted: "Знято бан",
  ban_appeal_submitted: "Подано апеляцію",
  ban_appeal_accepted: "Апеляцію задоволено",
  ban_appeal_rejected: "Апеляцію відхилено",
  signature_banned: "Заборонено підпис",
  signature_ban_lifted: "Знято заборону підпису",
  premoderation_set: "Змінено премодерацію",
  forum_created: "Створено розділ",
  forum_updated: "Змінено розділ",
  category_created: "Створено категорію",
  category_updated: "Змінено категорію",
  ranking_settings_updated: "Змінено рейтинг тем",
  report_settings_updated: "Змінено автоприховування",
  signatures_switched: "Змінено доступність підписів",
  trash_settings_updated: "Змінено зберігання в кошику",
};

const SANCTIONS: Readonly<Record<string, string>> = {
  WARNING: "Попередження",
  READ_ONLY: "Лише читання",
};

const SETTINGS: Readonly<Record<string, string>> = {
  autoHideThreshold: "поріг скарг",
  from: "було",
  to: "стало",
  enabled: "увімкнено",
  mode: "режим",
  threshold: "поріг",
};

const VALUES: Readonly<Record<string, string>> = {
  true: "так",
  false: "ні",
  OFF: "вимкнено",
  NEWCOMERS: "новачки",
  ALL: "усі",
};

/** «mode=ALL;threshold=1» → «режим: усі, поріг: 1». */
export function journalChange(change: string): string {
  return change
    .split(";")
    .map((pair) => {
      const [name, value = ""] = pair.split("=");
      return `${SETTINGS[name] ?? name}: ${VALUES[value] ?? value}`;
    })
    .join(", ");
}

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

function isKind(value: string): value is ForumJournalKind {
  return ["TOPICS", "POSTS", "USERS", "SYSTEM"].includes(value);
}

/** Reads filters from the URL, ignoring anything unexpected. */
export function journalFilters(
  query: Readonly<Record<string, string | string[] | undefined>>,
): JournalFilters {
  const one = (key: string) =>
    typeof query[key] === "string" ? (query[key] as string).trim() : "";
  const kind = one("kind");
  const days = Number(one("days"));
  return {
    kind: isKind(kind) ? kind : "ALL",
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
  forumId?: string | null;
  subject?: ForumMemberName | null;
  sanctionKind?: string | null;
  expiresAt?: string | null;
  change?: string | null;
  topicTitle?: string | null;
  postNumber?: number | null;
  reason?: string | null;
  comment?: string | null;
  fromForumId?: string | null;
  toForumId?: string | null;
  occurredAt: unknown;
}>;

const SETTING_ACTIONS = new Set([
  "premoderation_set",
  "forum_created",
  "forum_updated",
  "category_created",
  "category_updated",
  "ranking_settings_updated",
  "report_settings_updated",
  "signatures_switched",
  "trash_settings_updated",
]);
const USER_ACTIONS = new Set([
  "sanction_issued",
  "sanction_revoked",
  "ban_issued",
  "ban_lifted",
  "ban_appeal_submitted",
  "ban_appeal_accepted",
  "ban_appeal_rejected",
  "signature_banned",
  "signature_ban_lifted",
]);

export function journalActor(entry: JournalEntry): string {
  if (entry.automatic) return "Система";
  return entry.actor ? forumMemberName(entry.actor) : "Невідомо";
}

export function journalObject(
  entry: JournalEntry,
  sections: Readonly<Record<string, string>> = {},
): string {
  if (entry.subject) return `Учасник: ${forumMemberName(entry.subject)}`;
  if (SETTING_ACTIONS.has(entry.action)) {
    const section = entry.forumId ? sections[entry.forumId] : null;
    return section ? `Розділ «${section}»` : "Налаштування форуму";
  }
  if (USER_ACTIONS.has(entry.action)) return "Учасник";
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
  if (entry.sanctionKind) {
    parts.push(SANCTIONS[entry.sanctionKind] ?? entry.sanctionKind);
  }
  if (entry.expiresAt) {
    const until = new Date(entry.expiresAt);
    if (Number.isFinite(until.getTime())) {
      parts.push(`до ${until.toLocaleDateString("uk-UA")}`);
    }
  }
  if (entry.change) parts.push(journalChange(entry.change));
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
      (entry.forumId && sections[entry.forumId]) || "",
      journalObject(entry, sections),
      journalDetails(entry, sections),
    ]),
  ];
  return `﻿${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}
