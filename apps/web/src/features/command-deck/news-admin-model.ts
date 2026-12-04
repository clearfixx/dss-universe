/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/news-admin-model.ts
 *
 * 🎯 Purpose:
 * Pure view model for Command Deck › Новини: which editorial actions a row
 * offers and how a status reads.
 *
 * ⚠️ Important:
 * Offering an action is only a convenience. The API checks the publishing
 * permission and the administrative role for every change; a refusal is shown.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { NewsArticleStatus } from "@/gql/graphql";

export const NEWS_STATUS_LABEL: Record<NewsArticleStatus, string> = {
  APPROVED: "Схвалено",
  ARCHIVED: "В архіві",
  CHANGES_REQUESTED: "Потребує змін",
  DRAFT: "Чернетка",
  IN_REVIEW: "На модерації",
  PUBLISHED: "Опубліковано",
  SCHEDULED: "Заплановано",
};

export type NewsRowActions = Readonly<{
  unpublish: boolean;
  archive: boolean;
  changeAuthor: boolean;
}>;

export function newsRowActions(status: NewsArticleStatus): NewsRowActions {
  return {
    unpublish: status === "PUBLISHED",
    archive: status !== "ARCHIVED",
    changeAuthor: status !== "ARCHIVED",
  };
}

/** The reader-facing date: the display date when set, otherwise the publication date. */
export function newsListDate(article: {
  displayPublishedAt: string | null;
  publishedAt: string | null;
  createdAt: string;
}): string {
  return article.displayPublishedAt ?? article.publishedAt ?? article.createdAt;
}

/**
 * Resolves the requested page of the editorial list. An invalid value is the first
 * page; a page past the last one redirects to the last page; an empty list stays on page 1.
 */
export function resolveNewsPage(
  raw: string | undefined,
  totalPages: number,
): Readonly<{ page: number; redirectTo: number | null }> {
  const parsed = Number.parseInt(raw ?? "", 10);
  const requested = Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
  if (totalPages < 1) return { page: 1, redirectTo: null };
  if (requested > totalPages)
    return { page: totalPages, redirectTo: totalPages };
  return { page: requested, redirectTo: null };
}
