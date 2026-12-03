/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/news-publication-count.module.ts
 *
 * 🎯 Purpose:
 * Publishes the count from a module that global composition can import without a cycle.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { NEWS_PUBLICATION_COUNT } from './contracts/news-publication-count.contract';
import { PrismaNewsPublicationCount } from './infrastructure/prisma-news-publication-count';

@Module({
  imports: [PrismaModule],
  providers: [
    { provide: NEWS_PUBLICATION_COUNT, useClass: PrismaNewsPublicationCount },
  ],
  exports: [NEWS_PUBLICATION_COUNT],
})
export class NewsPublicationCountModule {}
