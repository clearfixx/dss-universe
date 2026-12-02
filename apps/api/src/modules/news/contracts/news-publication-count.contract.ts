/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/contracts/news-publication-count.contract.ts
 *
 * 🎯 Purpose:
 * Counts an author's articles that anyone can read now.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export interface NewsPublicationCount {
  countPublicByAuthor(authorId: string): Promise<number>;
}

export const NEWS_PUBLICATION_COUNT = Symbol('NEWS_PUBLICATION_COUNT');
