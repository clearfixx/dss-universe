/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Composition
 * 📄 File: apps/api/src/composition/news-delivery/infrastructure/scoped-news-search.source.ts
 *
 * 🎯 Purpose:
 * News search source for the global Shared Search. It applies the same category
 * scope as the News catalog before any item, total, category count or facet is
 * computed.
 *
 * ⚠️ Important:
 * The scope is resolved inside the search snapshot. A failure propagates; the
 * search never falls back to an unscoped result.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaNewsSearchSession } from '@api/modules/news/infrastructure';
import type { NewsSearchSource } from '../news-search-source';
import { NewsCategoryScope } from './news-category-scope';

@Injectable()
export class ScopedNewsSearchSource implements NewsSearchSource {
  constructor(
    private readonly search: PrismaNewsSearchSession,
    private readonly scope: NewsCategoryScope,
  ) {}

  searchArticles(query: {
    term: string;
    page: number;
    pageSize: number;
    viewerId?: string;
  }) {
    return this.search.searchArticles(query, (transaction) =>
      this.scope.hiddenCategoryIds(transaction, query.viewerId),
    );
  }
}
