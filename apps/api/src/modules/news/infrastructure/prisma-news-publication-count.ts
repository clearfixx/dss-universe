/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/infrastructure/prisma-news-publication-count.ts
 *
 * 🎯 Purpose:
 * Published, public articles of one author; drafts and members-only never count.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { NewsPublicationCount } from '../contracts/news-publication-count.contract';

@Injectable()
export class PrismaNewsPublicationCount implements NewsPublicationCount {
  constructor(private readonly prisma: PrismaService) {}

  countPublicByAuthor(authorId: string): Promise<number> {
    return this.prisma.newsArticle.count({
      where: {
        authorId,
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publishedAt: { lte: new Date() },
      },
    });
  }
}
