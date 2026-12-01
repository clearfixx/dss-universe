/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-journal.ts
 *
 * 🎯 Purpose:
 * Forum moderation journal (owner mockup «Журнал модерації»): the forum's own
 * audit records for the sections the viewer moderates, with filters and the
 * header counters.
 *
 * ⚠️ Important:
 * Forum events only. Sanctions have their own journal; user and system events
 * belong to other modules. IP addresses and user agents are never selected.
 * Auto-hiding is recorded against the last reporter, so it is returned with no
 * actor: a reporter must never read as a moderator.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import { Prisma } from '@prisma/client';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumTopicsService } from './prisma-forum-topics';

const TOPIC_ACTIONS = [
  'forum.topic_trashed',
  'forum.topic_restored',
  'forum.topic_purged',
  'forum.topic_archived',
  'forum.topic_unarchived',
  'forum.topic_pinned',
  'forum.topic_unpinned',
  'forum.topic_closed',
  'forum.topic_reopened',
  'forum.topic_moved',
  'forum.topic_split',
  'forum.topics_merged',
  'forum.curator_assigned',
  'forum.curator_removed',
  'forum.answer_cleared',
] as const;
const POST_ACTIONS = [
  'forum.post_hidden',
  'forum.post_deleted',
  'forum.post_restored',
  'forum.post_purged',
  'forum.post_auto_hidden',
  'forum.post_reports_dismissed',
  'forum.posts_moved',
  'forum.vote_reversed',
  'forum.submission_approved',
  'forum.submission_rejected',
] as const;
const AUTO_HIDDEN = 'forum.post_auto_hidden';
export const FORUM_JOURNAL_ACTIONS: readonly string[] = [
  ...TOPIC_ACTIONS,
  ...POST_ACTIONS,
];
const MAX_LIMIT = 500;
const DAY = 86_400_000;

export type ForumJournalKind = 'ALL' | 'TOPICS' | 'POSTS';
export type ForumJournalFilter = {
  kind: ForumJournalKind;
  action: string | null;
  moderatorId: string | null;
  forumId: string | null;
  days: number | null;
  search: string | null;
};
export type ForumJournalEntry = {
  id: string;
  action: string;
  actorId: string | null;
  automatic: boolean;
  forumId: string;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  reason: string | null;
  comment: string | null;
  fromForumId: string | null;
  toForumId: string | null;
  occurredAt: Date;
};

type Row = {
  id: string;
  action: string;
  actorType: string;
  actorId: string | null;
  metadata: Record<string, unknown> | null;
  occurredAt: Date;
  forumId: string;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
};

const text = (value: unknown) =>
  typeof value === 'string' && value ? value : null;

@Injectable()
export class ForumJournalService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
  ) {}

  async list(
    viewerId: string,
    filter: ForumJournalFilter,
    page: number,
    limit: number,
  ) {
    const forums = await this.scope(viewerId, filter.forumId);
    const take = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit) || 1));
    const safePage = Math.min(1000, Math.max(1, Math.trunc(page) || 1));
    const where = this.where(forums, filter);
    const [rows, count] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        SELECT a."id", a."action", a."actorType"::text AS "actorType",
          a."actorId", a."metadata", a."occurredAt",
          COALESCE(t."forumId", s."forumId") AS "forumId",
          t."id" AS "topicId", t."title" AS "topicTitle",
          p."number" AS "postNumber"
        ${SOURCE} WHERE ${where}
        ORDER BY a."occurredAt" DESC, a."id" DESC
        LIMIT ${take} OFFSET ${(safePage - 1) * take}`,
      this.prisma.$queryRaw<Array<{ total: bigint }>>`
        SELECT COUNT(*) AS "total" ${SOURCE} WHERE ${where}`,
    ]);
    const items: ForumJournalEntry[] = rows.map((row) => {
      const data = row.metadata ?? {};
      const automatic =
        row.actorType === 'SYSTEM' || row.action === AUTO_HIDDEN;
      return {
        id: row.id,
        action: row.action.replace(/^forum\./, ''),
        actorId: automatic ? null : row.actorId,
        automatic,
        forumId: row.forumId,
        topicId: row.topicId,
        topicTitle: row.topicTitle,
        postNumber:
          row.postNumber ??
          (typeof data.number === 'number' ? data.number : null),
        reason: text(data.reason),
        comment: text(data.comment),
        fromForumId: text(data.fromForumId),
        toForumId: text(data.toForumId),
        occurredAt: row.occurredAt,
      };
    });
    return {
      items,
      total: Number(count[0]?.total ?? 0),
      page: safePage,
      limit: take,
    };
  }

  /** Header counters over every section the viewer moderates. */
  async summary(viewerId: string, now = new Date()) {
    const forums = await this.scope(viewerId, null);
    const where = this.where(forums, {
      kind: 'ALL',
      action: null,
      moderatorId: null,
      forumId: null,
      days: null,
      search: null,
    });
    const month = new Date(now.getTime() - 30 * DAY);
    const before = new Date(now.getTime() - 60 * DAY);
    const [totals, top, moderators] = await Promise.all([
      this.prisma.$queryRaw<
        Array<{ total: bigint; recent: bigint; earlier: bigint }>
      >`
        SELECT COUNT(*) AS "total",
          COUNT(*) FILTER (WHERE a."occurredAt" >= ${month}) AS "recent",
          COUNT(*) FILTER (
            WHERE a."occurredAt" >= ${before} AND a."occurredAt" < ${month}
          ) AS "earlier"
        ${SOURCE} WHERE ${where}`,
      this.prisma.$queryRaw<Array<{ action: string }>>`
        SELECT a."action" ${SOURCE} WHERE ${where}
        GROUP BY a."action" ORDER BY COUNT(*) DESC, a."action" LIMIT 1`,
      this.prisma.$queryRaw<Array<{ actorId: string }>>`
        SELECT DISTINCT a."actorId" ${SOURCE}
        WHERE ${where} AND a."actorType"::text = 'USER'
          AND a."action" <> ${AUTO_HIDDEN} AND a."actorId" IS NOT NULL
        LIMIT 200`,
    ]);
    return {
      total: Number(totals[0]?.total ?? 0),
      last30Days: Number(totals[0]?.recent ?? 0),
      previous30Days: Number(totals[0]?.earlier ?? 0),
      topAction: top[0]?.action.replace(/^forum\./, '') ?? null,
      moderatorIds: moderators.map(({ actorId }) => actorId),
    };
  }

  private where(forums: string[], filter: ForumJournalFilter): Prisma.Sql {
    const actions: readonly string[] =
      filter.kind === 'TOPICS'
        ? TOPIC_ACTIONS
        : filter.kind === 'POSTS'
          ? POST_ACTIONS
          : FORUM_JOURNAL_ACTIONS;
    const parts: Prisma.Sql[] = [
      Prisma.sql`a."action" IN (${Prisma.join([...actions])})`,
      Prisma.sql`COALESCE(t."forumId", s."forumId") IN (${Prisma.join(forums)})`,
      // A member removing their own reply is not a moderation action.
      Prisma.sql`COALESCE(a."metadata"->>'byAuthor', 'false') <> 'true'`,
    ];
    if (filter.action) {
      parts.push(Prisma.sql`a."action" = ${`forum.${filter.action}`}`);
    }
    if (filter.moderatorId) {
      parts.push(
        Prisma.sql`a."actorId" = ${filter.moderatorId} AND a."action" <> ${AUTO_HIDDEN}`,
      );
    }
    if (filter.days) {
      const days = Math.min(3650, Math.max(1, Math.trunc(filter.days)));
      parts.push(
        Prisma.sql`a."occurredAt" >= ${new Date(Date.now() - days * DAY)}`,
      );
    }
    const term = filter.search?.trim().slice(0, 100);
    if (term) {
      const like = `%${term.replace(/[\\%_]/g, '\\$&')}%`;
      parts.push(Prisma.sql`t."title" ILIKE ${like}`);
    }
    return Prisma.join(parts, ' AND ');
  }

  private async scope(viewerId: string, forumId: string | null) {
    const viewer = await this.viewers.read(viewerId, new Date());
    const moderated = await this.topics.moderatedForumIds(viewer);
    if (moderated.length === 0) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only moderators can open the journal.',
      );
    }
    if (forumId === null) return moderated;
    if (!moderated.includes(forumId)) {
      throw new ForumCommandError('NOT_FOUND', 'Forum was not found.');
    }
    return [forumId];
  }
}

const SOURCE = Prisma.sql`
  FROM "audit_records" a
  LEFT JOIN "forum_posts" p
    ON a."targetType" = 'ForumPost' AND p."id" = a."targetId"
  LEFT JOIN "forum_submissions" s
    ON a."targetType" = 'ForumSubmission' AND s."id" = a."targetId"
  LEFT JOIN "forum_topics" t ON t."id" = COALESCE(
    p."topicId",
    s."topicId",
    CASE WHEN a."targetType" = 'ForumTopic' THEN a."targetId" END
  )`;
