/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-retention.ts
 *
 * 🎯 Purpose:
 * Words and dates of the trash retention period.
 *
 * ⚠️ Important:
 * Mirrors the API: the period counts from removal, but never from before the
 * day it was switched on.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { forumPlural } from "./forum-format";

export type ForumRetention = Readonly<{
  retentionDays: number;
  enabledAt?: unknown;
  canManage: boolean;
}>;

const DAY = 86_400_000;
const DATE = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  year: "2-digit",
});

/** The day an item is erased automatically; null when nothing will be. */
export function retentionDeadline(
  removedAt: unknown,
  retention: ForumRetention,
): string | null {
  if (!retention.retentionDays || !retention.enabledAt || !removedAt) {
    return null;
  }
  const start = Math.max(
    new Date(String(removedAt)).getTime(),
    new Date(String(retention.enabledAt)).getTime(),
  );
  return Number.isFinite(start)
    ? DATE.format(start + retention.retentionDays * DAY)
    : null;
}

export function retentionNote(retention: ForumRetention): string {
  const days = retention.retentionDays;
  return days
    ? `Автоочищення: через ${days} ${forumPlural(days, ["день", "дні", "днів"])} після видалення.`
    : "Автоочищення вимкнене: усе зберігається, доки не видалять остаточно.";
}
