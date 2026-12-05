/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/infrastructure/repositories/prisma-news.repository.ts
 *
 * 🎯 Purpose:
 * Reads owned News state and delegates cross-owner writes through a semantic transaction port.
 *
 * 🧠 Responsibilities:
 * • reads and maps owned News rows and editorial pages;
 * • delegates atomic cross-owner writes through the News-owned semantic port.
 *
 * 🏗️ Architecture:
 * News persistence adapter; transaction composition lives explicitly at the root.
 *
 * ⚠️ Important:
 * This repository must not receive a foreign target writer or expose its Prisma client.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type NewsArticle as NewsArticleRow } from '@prisma/client';
import type { EditorDocument } from '@dss/editor';

import { PrismaService } from '@api/core/database';
import {
  NEWS_DRAFT_TRANSACTION,
  type NewsDraftTransaction,
} from '../../domain/ports/news-draft-transaction.interface';
import type {
  NewsCategoryAssignmentFact,
  NewsRepository,
} from '../../domain/repositories/news.repository.interface';
import type {
  CreateNewsDraft,
  NewsArticle,
  NewsEditorialListPage,
  NewsCalendarQuery,
  NewsEditorialListQuery,
  SaveNewsDraft,
} from '../../domain/types/news-article.type';

@Injectable()
export class PrismaNewsRepository implements NewsRepository {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(NEWS_DRAFT_TRANSACTION)
    private readonly writes: NewsDraftTransaction,
  ) {}

  createDraft(input: CreateNewsDraft): Promise<NewsArticle> {
    return this.writes.createDraft(input);
  }

  async findById(id: string): Promise<NewsArticle | null> {
    const article = await this.prisma.newsArticle.findUnique({ where: { id } });
    return article ? this.toDomain(article) : null;
  }

  async categoryGates(articleId: string): Promise<{
    allowComments: boolean;
    allowRating: boolean;
    categoryIds: string[];
  }> {
    const links = await this.prisma.newsArticleCategory.findMany({
      where: { articleId },
      select: {
        category: {
          select: { id: true, allowComments: true, allowRating: true },
        },
      },
    });
    return {
      allowComments: links.every(({ category }) => category.allowComments),
      allowRating: links.every(({ category }) => category.allowRating),
      categoryIds: links.map(({ category }) => category.id),
    };
  }

  async categoryVisibilityFacts(): Promise<NewsCategoryAssignmentFact[]> {
    const rows = await this.prisma.newsCategory.findMany({
      select: {
        id: true,
        parentId: true,
        isActive: true,
        accessMode: true,
        allowedPostTypes: true,
        audience: { select: { subjectKey: true } },
      },
    });
    return rows.map(({ audience, ...row }) => ({
      ...row,
      audienceKeys: audience.map(({ subjectKey }) => subjectKey),
    }));
  }

  async findBySlug(
    language: string,
    slug: string,
  ): Promise<NewsArticle | null> {
    const article = await this.prisma.newsArticle.findUnique({
      where: { language_slug: { language, slug } },
    });
    return article ? this.toDomain(article) : null;
  }

  async listCalendar(input: NewsCalendarQuery): Promise<NewsArticle[]> {
    const rows = await this.prisma.newsArticle.findMany({
      where: {
        ...(input.includeAll ? {} : { authorId: input.actorId }),
        OR: [
          {
            status: {
              in: [
                'DRAFT',
                'IN_REVIEW',
                'CHANGES_REQUESTED',
                'APPROVED',
                'SCHEDULED',
              ],
            },
            scheduledFor: { gte: input.from, lt: input.to },
          },
          {
            status: 'PUBLISHED',
            OR: [
              { displayPublishedAt: { gte: input.from, lt: input.to } },
              {
                displayPublishedAt: null,
                publishedAt: { gte: input.from, lt: input.to },
              },
            ],
          },
        ],
      },
      orderBy: [{ scheduledFor: 'asc' }, { id: 'asc' }],
      take: 500,
    });
    return rows.map((row) => this.toDomain(row));
  }

  async listEditorial(
    input: NewsEditorialListQuery,
  ): Promise<NewsEditorialListPage> {
    const where: Prisma.NewsArticleWhereInput = {
      ...(input.includeAll ? {} : { authorId: input.actorId }),
      ...(input.statuses?.length ? { status: { in: input.statuses } } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.newsArticle.findMany({
        where,
        orderBy: [{ updatedAt: 'desc' }, { id: 'desc' }],
        skip: (input.page - 1) * input.pageSize,
        take: input.pageSize,
      }),
      this.prisma.newsArticle.count({ where }),
    ]);
    return {
      items: rows.map((row) => this.toDomain(row)),
      total,
      page: input.page,
      pageSize: input.pageSize,
      totalPages: Math.ceil(total / input.pageSize),
    };
  }

  saveDraft(input: SaveNewsDraft): Promise<NewsArticle | null> {
    return this.writes.saveDraft(input);
  }

  private toDomain(article: NewsArticleRow): NewsArticle {
    return {
      ...article,
      document: article.document as unknown as EditorDocument,
    };
  }
}
