/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/application/services/news-workflow.service.ts
 *
 * 🎯 Purpose:
 * Coordinates editorial transitions with owned permissions and minimal attachment readiness evidence.
 *
 * 🧠 Responsibilities:
 * • preserves permissions, approval versions and bounded editorial transitions;
 * • requires ready/public attachment facts before review or publication.
 *
 * 🏗️ Architecture:
 * News-owned workflow; attachment evidence enters through a News-owned port.
 *
 * ⚠️ Important:
 * Do not conflate draft attachment access with stricter editorial readiness.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  Permission,
  type PermissionKey,
  PermissionsService,
} from '@api/core/authorization';
import {
  NEWS_REPOSITORY,
  type NewsRepository,
} from '../../domain/repositories/news.repository.interface';
import {
  NEWS_WORKFLOW_REPOSITORY,
  type NewsWorkflowRepository,
} from '../../domain/repositories/news-workflow.repository.interface';
import type { NewsEditorialTransitionResult } from '../../domain/types/news-editorial.type';
import type { NewsArticle } from '../../domain/types/news-article.type';
import {
  NEWS_MEDIA_EVIDENCE,
  type NewsMediaEvidenceReader,
} from '../../domain/ports/news-media-evidence.interface';
import type { EditorNode } from '@dss/editor';
import { NewsPostTemplateService } from './news-post-template.service';

@Injectable()
export class NewsWorkflowService {
  constructor(
    @Inject(NEWS_REPOSITORY) private readonly news: NewsRepository,
    @Inject(NEWS_WORKFLOW_REPOSITORY)
    private readonly workflow: NewsWorkflowRepository,
    private readonly templates: NewsPostTemplateService,
    private readonly permissions: PermissionsService,
    @Inject(NEWS_MEDIA_EVIDENCE)
    private readonly media: NewsMediaEvidenceReader,
  ) {}

  async submit(
    actorId: string,
    articleId: string,
  ): Promise<NewsEditorialTransitionResult> {
    const article = await this.article(articleId);
    // Editors with News rights may submit any draft on the author's behalf.
    if (article.authorId !== actorId && !(await this.canManageAny(actorId))) {
      throw new ForbiddenException('Only the News author may submit it.');
    }
    if (article.status !== 'DRAFT' && article.status !== 'CHANGES_REQUESTED') {
      throw new ConflictException('This News article cannot be submitted.');
    }
    await this.assertReady(article);
    return this.transition(article, actorId, 'IN_REVIEW', 'SUBMITTED', null);
  }

  async requestChanges(
    actorId: string,
    articleId: string,
    reason: string,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsReview);
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 5 || normalizedReason.length > 1000) {
      throw new BadRequestException(
        'A change request reason must be 5–1000 characters.',
      );
    }
    const article = await this.article(articleId);
    if (article.status !== 'IN_REVIEW') {
      throw new ConflictException('Only News in review may request changes.');
    }
    return this.transition(
      article,
      actorId,
      'CHANGES_REQUESTED',
      'CHANGES_REQUESTED',
      normalizedReason,
    );
  }

  async approve(
    actorId: string,
    articleId: string,
    reason?: string,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsReview);
    const article = await this.article(articleId);
    if (article.status !== 'IN_REVIEW') {
      throw new ConflictException('Only News in review may be approved.');
    }
    await this.assertReady(article);
    return this.transition(
      article,
      actorId,
      'APPROVED',
      'APPROVED',
      reason?.trim() || null,
    );
  }

  async publish(
    actorId: string,
    articleId: string,
    displayPublishedAt?: Date,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsPublish);
    const article = await this.article(articleId);
    if (article.status !== 'APPROVED') {
      throw new ConflictException('Only approved News may be published.');
    }
    if (article.approvedVersion !== article.currentVersion) {
      throw new ConflictException(
        'The approved revision is no longer the current revision.',
      );
    }
    await this.assertReady(article);
    const displayDate = displayPublishedAt
      ? this.assertDisplayDate(displayPublishedAt, new Date())
      : undefined;
    return this.transition(article, actorId, 'PUBLISHED', 'PUBLISHED', null, {
      displayPublishedAt: displayDate,
    });
  }

  /** Assigns the byline of an article; requires news.publish. */
  async setAuthor(actorId: string, articleId: string, authorId: string) {
    await this.requirePermission(actorId, Permission.NewsPublish);
    await this.article(articleId);
    await this.workflow.setAuthor({ articleId, actorId, authorId });
    return this.article(articleId);
  }

  /** Takes a published News item back to moderation (IN_REVIEW). */
  async unpublish(
    actorId: string,
    articleId: string,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsPublish);
    const article = await this.article(articleId);
    if (article.status !== 'PUBLISHED') {
      throw new ConflictException('Only published News may be taken down.');
    }
    return this.transition(article, actorId, 'IN_REVIEW', 'UNPUBLISHED', null);
  }

  /** Soft delete: the item is archived and leaves the public site. */
  async archive(
    actorId: string,
    articleId: string,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsPublish);
    const article = await this.article(articleId);
    if (article.status === 'ARCHIVED') {
      throw new ConflictException('This News article is already archived.');
    }
    return this.transition(article, actorId, 'ARCHIVED', 'ARCHIVED', null);
  }

  async schedule(
    actorId: string,
    articleId: string,
    scheduledFor: Date,
    displayPublishedAt?: Date,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsPublish);
    const article = await this.article(articleId);
    if (article.status !== 'APPROVED') {
      throw new ConflictException('Only approved News may be scheduled.');
    }
    if (article.approvedVersion !== article.currentVersion) {
      throw new ConflictException(
        'The approved revision is no longer the current revision.',
      );
    }
    await this.assertReady(article);
    const now = new Date();
    const publicationDate = this.assertScheduleDate(scheduledFor, now);
    const displayDate = displayPublishedAt
      ? this.assertDisplayDate(displayPublishedAt, publicationDate)
      : publicationDate;
    return this.transition(article, actorId, 'SCHEDULED', 'SCHEDULED', null, {
      scheduledFor: publicationDate,
      displayPublishedAt: displayDate,
    });
  }

  async cancelSchedule(
    actorId: string,
    articleId: string,
    reason: string,
  ): Promise<NewsEditorialTransitionResult> {
    await this.requirePermission(actorId, Permission.NewsPublish);
    const normalizedReason = reason.trim();
    if (normalizedReason.length < 5 || normalizedReason.length > 1000) {
      throw new BadRequestException(
        'A schedule cancellation reason must be 5–1000 characters.',
      );
    }
    const article = await this.article(articleId);
    if (article.status !== 'SCHEDULED') {
      throw new ConflictException('Only scheduled News may be unscheduled.');
    }
    return this.transition(
      article,
      actorId,
      'APPROVED',
      'SCHEDULE_CANCELLED',
      normalizedReason,
    );
  }

  publishDue(now = new Date(), limit = 50) {
    const boundedLimit = Math.min(Math.max(Math.trunc(limit), 1), 100);
    return this.workflow.publishDue(now, boundedLimit);
  }

  private async article(articleId: string): Promise<NewsArticle> {
    const article = await this.news.findById(articleId);
    if (!article) throw new NotFoundException('News article was not found.');
    return article;
  }

  private async canManageAny(actorId: string): Promise<boolean> {
    const profile = await this.permissions.getAccessProfileByUserId(actorId);
    return (
      profile.permissions.includes(Permission.NewsPublish) ||
      profile.permissions.includes(Permission.NewsReview)
    );
  }

  private async requirePermission(
    actorId: string,
    permission: PermissionKey,
  ): Promise<void> {
    const profile = await this.permissions.getAccessProfileByUserId(actorId);
    if (!profile.permissions.includes(permission)) {
      throw new ForbiddenException(`Missing permission: ${permission}.`);
    }
  }

  private async transition(
    article: NewsArticle,
    actorId: string,
    nextStatus: NewsArticle['status'],
    action: Parameters<NewsWorkflowRepository['transition']>[0]['action'],
    reason: string | null,
    dates: Pick<
      Parameters<NewsWorkflowRepository['transition']>[0],
      'scheduledFor' | 'displayPublishedAt'
    > = {},
  ): Promise<NewsEditorialTransitionResult> {
    const result = await this.workflow.transition({
      articleId: article.id,
      actorId,
      expectedStatus: article.status,
      expectedVersion: article.currentVersion,
      nextStatus,
      action,
      reason,
      ...dates,
    });
    if (!result) {
      throw new ConflictException(
        'The News editorial state changed in another session.',
      );
    }
    return result;
  }

  private async assertReady(article: NewsArticle): Promise<void> {
    this.templates.assertReady(article);
    const ids = new Set<string>();
    const visit = (node: EditorNode): void => {
      if (
        node.type === 'attachment' &&
        typeof node.attrs?.mediaId === 'string'
      ) {
        ids.add(node.attrs.mediaId);
      }
      node.content?.forEach(visit);
    };
    visit(article.document.content);
    await Promise.all(
      [...ids].map(async (id) => {
        const media = await this.media.findById(id);
        if (!media || !media.isReady || !media.isPublic) {
          throw new BadRequestException(
            'Every News attachment must be ready and match article visibility before review or publication.',
          );
        }
      }),
    );
  }

  private assertScheduleDate(value: Date, now: Date): Date {
    const date = new Date(value);
    const minimum = now.getTime() + 60_000;
    const maximum = now.getTime() + 366 * 24 * 60 * 60 * 1000;
    if (
      Number.isNaN(date.getTime()) ||
      date.getTime() < minimum ||
      date.getTime() > maximum
    ) {
      throw new BadRequestException(
        'Scheduled publication must be 1 minute to 366 days in the future.',
      );
    }
    return date;
  }

  private assertDisplayDate(value: Date, activationDate: Date): Date {
    const date = new Date(value);
    const oldest = activationDate.getTime() - 20 * 366 * 24 * 60 * 60 * 1000;
    if (
      Number.isNaN(date.getTime()) ||
      date.getTime() > activationDate.getTime() ||
      date.getTime() < oldest
    ) {
      throw new BadRequestException(
        'Display publication date must not be future-dated or over 20 years old.',
      );
    }
    return date;
  }
}
