/**
 * ===============================================================
 * DSS Universe
 * Module: Forum facts persistence
 * Purpose: Checks current link generation, News publication and topic access.
 * Boundary: News publication is read through its narrow owner facts port.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import {
  NEWS_DISCUSSION_FACTS,
  type NewsDiscussionFactsReader,
} from '@api/modules/news';
import {
  FORUM_SUBJECT_VISIBILITY,
  type ForumSubjectVisibility,
} from '../contracts/forum-subject-visibility.contract';
import type {
  ForumNewsLinkRef,
  ForumNewsLinkVisibility,
} from '../contracts/forum-news-link-visibility.contract';

@Injectable()
export class PrismaForumNewsLinkVisibility implements ForumNewsLinkVisibility {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FORUM_SUBJECT_VISIBILITY)
    private readonly subjects: ForumSubjectVisibility,
    @Inject(NEWS_DISCUSSION_FACTS)
    private readonly news: NewsDiscussionFactsReader,
  ) {}

  async visibleLinks(
    viewerId: string,
    refs: readonly ForumNewsLinkRef[],
  ): Promise<ReadonlySet<string>> {
    if (!refs.length) return new Set();
    const current = await this.prisma.forumNewsDiscussion.findMany({
      where: { newsArticleId: { in: refs.map((ref) => ref.articleId) } },
      select: { newsArticleId: true, topicId: true, linkedAt: true },
    });
    const requested = new Set(
      refs.map(
        ({ articleId, topicId, linkedAt }) =>
          `${articleId}:${topicId}:${linkedAt.toISOString()}`,
      ),
    );
    const links = current.filter((row) =>
      requested.has(
        `${row.newsArticleId}:${row.topicId}:${row.linkedAt.toISOString()}`,
      ),
    );
    const published = await Promise.all(
      [...new Set(links.map((row) => row.newsArticleId))].map(
        async (articleId) =>
          [
            articleId,
            (await this.news.find(articleId, new Date()))?.published === true,
          ] as const,
      ),
    );
    const publishedIds = new Set(
      published.filter(([, allowed]) => allowed).map(([id]) => id),
    );
    const visible = await this.subjects.visibleSubjects(
      viewerId,
      links.map((row) => ({
        subjectType: 'ForumTopic',
        subjectId: row.topicId,
      })),
    );
    return new Set(
      links
        .filter(
          (row) =>
            publishedIds.has(row.newsArticleId) &&
            visible.has(`ForumTopic:${row.topicId}`),
        )
        .map(
          (row) =>
            `${row.newsArticleId}:${row.topicId}:${row.linkedAt.toISOString()}`,
        ),
    );
  }
}
