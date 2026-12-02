/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Content Target Composition
 * 📄 File: apps/api/src/composition/content-targets/infrastructure/prisma-news-draft.transaction.ts
 *
 * 🎯 Purpose:
 * Keeps News drafts, revisions, targets, Media references and evidence in one transaction.
 *
 * 🧠 Responsibilities:
 * • persists draft/revision/reference changes with canonical target identity;
 * • replaces versioned public search evidence atomically with the authored revision;
 * • appends owner and target audit/outbox in the same transaction.
 *
 * 🏗️ Architecture:
 * Explicit root infrastructure unit of work for the News/Interactions/Media write boundary.
 *
 * ⚠️ Important:
 * Semantic ports contain no ORM client; only the guarded technical adapter receives it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';
import { Prisma, type NewsArticle as NewsArticleRow } from '@prisma/client';
import type { EditorDocument } from '@dss/editor';
import { randomUUID } from 'node:crypto';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import { PrismaInteractionTargetWriter } from '@api/modules/interactions/infrastructure';
import { newsTagSlug } from '@api/modules/news/domain/rules/news-tag.rules';
import { syncDocumentMediaReferences } from '../../media-references/sync-document-media-references';
import {
  NEWS_INTERACTION_KIND,
  NEWS_SEARCH_PROJECTION_VERSION,
  type NewsDraftTransaction,
  type CreateNewsDraft,
  type NewsArticle,
  type SaveNewsDraft,
} from '@api/modules/news';

const PRODUCER = 'dss.api.news';
const OWNER_TYPE = 'NewsArticle';
const ATTACHMENT_PURPOSE = 'news.attachment';
const NEWS_MEDIA_PURPOSE = 'news.media';
@Injectable()
export class PrismaNewsDraftTransaction implements NewsDraftTransaction {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
    private readonly interactionTargets: PrismaInteractionTargetWriter,
  ) {}

  async createDraft(input: CreateNewsDraft): Promise<NewsArticle> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const articleId = randomUUID();
        const interactionTargetId = randomUUID();
        await this.interactionTargets.register(transaction, {
          id: interactionTargetId,
          kind: NEWS_INTERACTION_KIND,
          ownerModule: 'news',
          ownerType: OWNER_TYPE,
          ownerId: articleId,
          actorId: input.authorId,
        });
        const article = await transaction.newsArticle.create({
          data: {
            id: articleId,
            interactionTargetId,
            authorId: input.authorId,
            postType: input.postType,
            visibility: input.visibility,
            language: input.language,
            slug: input.slug,
            title: input.title,
            shortText: input.shortText,
            document: input.document as unknown as Prisma.InputJsonValue,
            templateData: input.templateData as Prisma.InputJsonValue,
            plainText: input.plainText,
            searchText: input.searchText,
            coverMediaId: input.coverMediaId,
            allowComments: input.allowComments ?? true,
            scheduledFor: input.scheduledFor ?? null,
            shortDocument: input.shortDocument
              ? (input.shortDocument as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
            searchProjection: {
              create: {
                sourceVersion: 1,
                projectionVersion: NEWS_SEARCH_PROJECTION_VERSION,
                publicSearchText: input.publicSearchText,
                hasContentGates: input.hasContentGates,
              },
            },
          },
        });
        await this.syncAttachments(
          transaction,
          articleId,
          input.authorId,
          input.attachmentMediaIds,
        );
        await this.syncTaxonomy(transaction, articleId, input);
        await this.syncNewsMedia(transaction, articleId, input);
        const revision = await transaction.newsRevision.create({
          data: {
            articleId,
            version: 1,
            editorId: input.authorId,
            postType: input.postType,
            language: input.language,
            slug: input.slug,
            title: input.title,
            shortText: input.shortText,
            document: input.document as unknown as Prisma.InputJsonValue,
            templateData: input.templateData as Prisma.InputJsonValue,
            plainText: input.plainText,
            searchText: input.searchText,
            coverMediaId: input.coverMediaId,
            changeSummary: 'Initial draft',
          },
        });
        const payload = {
          articleId,
          authorId: input.authorId,
          revisionId: revision.id,
          version: 1,
          postType: input.postType,
          language: input.language,
          slug: input.slug,
          status: article.status,
        };
        await this.audit.append(transaction, {
          action: 'news.article.created',
          actorType: 'USER',
          actorId: input.authorId,
          targetType: OWNER_TYPE,
          targetId: articleId,
          metadata: payload,
        });
        await this.outbox.append(
          transaction,
          createEventEnvelope({
            name: 'news.article.created.v1',
            version: 1,
            category: 'domain',
            producer: PRODUCER,
            actorId: input.authorId,
            aggregate: { type: OWNER_TYPE, id: articleId },
            payload,
          }),
        );
        return this.toDomain(article);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'News slug already exists for this language.',
        );
      }
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      ) {
        throw new BadRequestException('Selected News author does not exist.');
      }
      throw error;
    }
  }

  async saveDraft(input: SaveNewsDraft): Promise<NewsArticle | null> {
    try {
      return await this.prisma.$transaction(async (transaction) => {
        const nextVersion = input.baseVersion + 1;
        const changed = await transaction.newsArticle.updateMany({
          where: {
            id: input.articleId,
            authorId: input.ownerId ?? input.authorId,
            currentVersion: input.baseVersion,
            status: { in: ['DRAFT', 'CHANGES_REQUESTED'] },
          },
          data: {
            postType: input.postType,
            visibility: input.visibility,
            language: input.language,
            slug: input.slug,
            title: input.title,
            shortText: input.shortText,
            document: input.document as unknown as Prisma.InputJsonValue,
            templateData: input.templateData as Prisma.InputJsonValue,
            plainText: input.plainText,
            searchText: input.searchText,
            coverMediaId: input.coverMediaId,
            allowComments: input.allowComments ?? true,
            ...(input.scheduledFor !== undefined
              ? { scheduledFor: input.scheduledFor }
              : {}),
            shortDocument: input.shortDocument
              ? (input.shortDocument as unknown as Prisma.InputJsonValue)
              : Prisma.DbNull,
            currentVersion: nextVersion,
          },
        });
        if (changed.count !== 1) return null;
        const searchProjection = {
          sourceVersion: nextVersion,
          projectionVersion: NEWS_SEARCH_PROJECTION_VERSION,
          publicSearchText: input.publicSearchText,
          hasContentGates: input.hasContentGates,
        };
        await transaction.newsSearchProjection.upsert({
          where: { articleId: input.articleId },
          create: { articleId: input.articleId, ...searchProjection },
          update: searchProjection,
        });
        await this.syncAttachments(
          transaction,
          input.articleId,
          input.authorId,
          input.attachmentMediaIds,
        );
        await this.syncTaxonomy(transaction, input.articleId, input);
        await this.syncNewsMedia(transaction, input.articleId, input);
        const revision = await transaction.newsRevision.create({
          data: {
            articleId: input.articleId,
            version: nextVersion,
            editorId: input.authorId,
            postType: input.postType,
            language: input.language,
            slug: input.slug,
            title: input.title,
            shortText: input.shortText,
            document: input.document as unknown as Prisma.InputJsonValue,
            templateData: input.templateData as Prisma.InputJsonValue,
            plainText: input.plainText,
            searchText: input.searchText,
            coverMediaId: input.coverMediaId,
            changeSummary: input.changeSummary,
          },
        });
        const article = await transaction.newsArticle.findUniqueOrThrow({
          where: { id: input.articleId },
        });
        const payload = {
          articleId: article.id,
          authorId: input.authorId,
          revisionId: revision.id,
          version: nextVersion,
          previousVersion: input.baseVersion,
          status: article.status,
        };
        await this.audit.append(transaction, {
          action: 'news.article.draft_saved',
          actorType: 'USER',
          actorId: input.authorId,
          targetType: OWNER_TYPE,
          targetId: article.id,
          metadata: payload,
        });
        await this.outbox.append(
          transaction,
          createEventEnvelope({
            name: 'news.article.draft-saved.v1',
            version: 1,
            category: 'domain',
            producer: PRODUCER,
            actorId: input.authorId,
            aggregate: { type: OWNER_TYPE, id: article.id },
            payload,
          }),
        );
        return this.toDomain(article);
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'News slug already exists for this language.',
        );
      }
      throw error;
    }
  }

  private toDomain(article: NewsArticleRow): NewsArticle {
    return {
      ...article,
      document: article.document as unknown as EditorDocument,
    };
  }

  /** One primary category and the entered tags; both replaced on every save. */
  private async syncTaxonomy(
    transaction: Prisma.TransactionClient,
    articleId: string,
    input: CreateNewsDraft,
  ): Promise<void> {
    const categoryId = input.categoryId ?? null;
    if (categoryId) {
      const category = await transaction.newsCategory.findUnique({
        where: { id: categoryId },
      });
      if (!category || !category.isActive) {
        throw new BadRequestException('Selected News category is unavailable.');
      }
      if (!category.allowedPostTypes.includes(input.postType)) {
        throw new BadRequestException(
          'The selected News category does not accept this post type.',
        );
      }
    }
    await transaction.newsArticleCategory.deleteMany({ where: { articleId } });
    if (categoryId) {
      await transaction.newsArticleCategory.create({
        data: { articleId, categoryId, isPrimary: true, position: 0 },
      });
    }
    await transaction.newsArticleTag.deleteMany({ where: { articleId } });
    for (const name of input.tagNames ?? []) {
      const slug = newsTagSlug(name);
      const tag = await transaction.newsTag.upsert({
        where: { slug },
        create: { name, slug },
        update: {},
      });
      await transaction.newsArticleTag.create({
        data: { articleId, tagId: tag.id },
      });
    }
  }

  /** Cover, video and gallery files, so editors can preview them. */
  private async syncNewsMedia(
    transaction: Prisma.TransactionClient,
    articleId: string,
    input: CreateNewsDraft,
  ): Promise<void> {
    const template = (input.templateData ?? {}) as Record<string, unknown>;
    const mediaIds: string[] = input.coverMediaId ? [input.coverMediaId] : [];
    if (typeof template.mediaId === 'string') mediaIds.push(template.mediaId);
    if (Array.isArray(template.imageMediaIds)) {
      for (const id of template.imageMediaIds) {
        if (typeof id === 'string') mediaIds.push(id);
      }
    }
    // Only files that exist can be referenced; other ids are opaque coordinates.
    const existing = mediaIds.length
      ? await transaction.media.findMany({
          where: { id: { in: mediaIds } },
          select: { id: true },
        })
      : [];
    await syncDocumentMediaReferences(
      transaction,
      {
        targetType: OWNER_TYPE,
        targetId: articleId,
        purpose: NEWS_MEDIA_PURPOSE,
      },
      input.actorId ?? input.authorId,
      existing.map((row) => row.id),
    );
  }

  private async syncAttachments(
    transaction: Prisma.TransactionClient,
    articleId: string,
    actorId: string,
    mediaIds: string[],
  ): Promise<void> {
    await syncDocumentMediaReferences(
      transaction,
      {
        targetType: OWNER_TYPE,
        targetId: articleId,
        purpose: ATTACHMENT_PURPOSE,
      },
      actorId,
      mediaIds,
    );
  }
}
