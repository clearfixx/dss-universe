/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Content Read Integration
 * 📄 File: apps/api/src/composition/content-reads/infrastructure/gate-publication-count.adapter.ts
 *
 * 🎯 Purpose:
 * Adds up public News articles and Research Lab pages for the PUBLICATIONS gate (owner 2026-12-01).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import type { GatePublicationCountReader } from '@api/modules/content-access';
import {
  NEWS_PUBLICATION_COUNT,
  type NewsPublicationCount,
} from '@api/modules/news';
import {
  RESEARCH_PUBLICATION_COUNT,
  type ResearchPublicationCount,
} from '@api/modules/research-lab';

@Injectable()
export class GatePublicationCountAdapter implements GatePublicationCountReader {
  constructor(
    @Inject(NEWS_PUBLICATION_COUNT)
    private readonly news: NewsPublicationCount,
    @Inject(RESEARCH_PUBLICATION_COUNT)
    private readonly research: ResearchPublicationCount,
  ) {}

  async countByAuthor(subjectId: string): Promise<number> {
    const [articles, pages] = await Promise.all([
      this.news.countPublicByAuthor(subjectId),
      this.research.countPublicByCreator(subjectId),
    ]);
    return articles + pages;
  }
}
