/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-journal.ts
 *
 * 🎯 Purpose:
 * Forum moderation journal (owner mockup «Журнал модерації»): audit records
 * for the sections the viewer moderates, with filters and the header counters.
 * «Користувачі» adds moderation of people and «Система» adds automatic actions
 * and forum settings changes (owner 2026-12-01).
 *
 * ⚠️ Important:
 * Moderation of people needs the same permission as the sanctions journal.
 * Settings of the whole forum are shown only to whole-forum moderators. IP
 * addresses and user agents are never selected, and of an event's metadata
 * only named fields leave this service.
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
const USER_ACTIONS = [
  'moderation.sanction_issued',
  'moderation.sanction_revoked',
  'moderation.ban_issued',
  'moderation.ban_lifted',
  'moderation.ban_appeal_submitted',
  'moderation.ban_appeal_accepted',
  'moderation.ban_appeal_rejected',
  'forum.signature_banned',
  'forum.signature_ban_lifted',
] as const;
/** Settings and structure of one section. */
const SECTION_SETTING_ACTIONS = [
  'forum.premoderation_set',
  'forum.forum_created',
  'forum.forum_updated',
] as const;
/** Settings of the whole forum. */
const GLOBAL_SETTING_ACTIONS = [
  'forum.category_created',
  'forum.category_updated',
  'forum.ranking_settings_updated',
  'forum.report_settings_updated',
  'forum.signatures_switched',
  'forum.trash_settings_updated',
] as const;
/** The only metadata of a settings change that is shown. */
const SETTING_FIELDS = [
  'autoHideThreshold',
  'from',
  'to',
  'enabled',
  'mode',
  'threshold',
] as const;
const MAX_LIMIT = 500;
const DAY = 86_400_000;

export type ForumJournalKind = 'ALL' | 'TOPICS' | 'POSTS' | 'USERS' | 'SYSTEM';
type Scope = {
  forums: string[];
  people: boolean;
  wholeForum: boolean;
};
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
  forumId: string | null;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  /** The member an event is about; only for moderation of people. */
  subjectId: string | null;
  sanctionKind: string | null;
  expiresAt: string | null;
  /** «name=value» pairs of a settings change. */
  change: string | null;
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
  forumId: string | null;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  subjectId: string | null;
  auditReason: string | null;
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
    const scope = await this.scope(viewerId, filter.forumId);
    if (filter.kind === 'USERS' && !scope.people) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'You cannot read moderation of members.',
      );
    }
    const take = Math.min(MAX_LIMIT, Math.max(1, Math.trunc(limit) || 1));
    const safePage = Math.min(1000, Math.max(1, Math.trunc(page) || 1));
    const where = this.where(scope, filter);
    const [rows, count] = await Promise.all([
      this.prisma.$queryRaw<Row[]>`
        SELECT a."id", a."action", a."actorType"::text AS "actorType",
          a."actorId", a."metadata", a."occurredAt",
          COALESCE(t."forumId", s."forumId", f."id") AS "forumId",
          a."reason" AS "auditReason",
          CASE
            WHEN a."action" NOT IN (${Prisma.join([...USER_ACTIONS])}) THEN NULL
            WHEN a."targetType" = 'User' THEN a."targetId"
            ELSE COALESCE(a."metadata"->>'subjectId', (
              SELECT b."metadata"->>'subjectId' FROM "audit_records" b
              WHERE b."action" = 'moderation.ban_issued'
                AND b."targetId" = a."metadata"->>'banId'
              LIMIT 1
            ))
          END AS "subjectId",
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
        action: shortAction(row.action),
        actorId: automatic ? null : row.actorId,
        automatic,
        forumId: row.forumId,
        topicId: row.topicId,
        topicTitle: row.topicTitle,
        postNumber:
          row.postNumber ??
          (typeof data.number === 'number' ? data.number : null),
        subjectId: row.subjectId,
        sanctionKind: text(data.kind),
        expiresAt:
          row.action === 'moderation.sanction_issued'
            ? text(data.expiresAt)
            : null,
        change: settingChange(row.action, data),
        reason: text(data.reason) ?? text(row.auditReason),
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
    const scope = await this.scope(viewerId, null);
    const where = this.where(scope, {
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
          -- Whoever appeals a ban is the banned member, not a moderator.
          AND a."action" <> 'moderation.ban_appeal_submitted'
        LIMIT 200`,
    ]);
    return {
      total: Number(totals[0]?.total ?? 0),
      last30Days: Number(totals[0]?.recent ?? 0),
      previous30Days: Number(totals[0]?.earlier ?? 0),
      topAction: top[0] ? shortAction(top[0].action) : null,
      canViewPeople: scope.people,
      moderatorIds: moderators.map(({ actorId }) => actorId),
    };
  }

  /** Which events of a tab this viewer may see. */
  private visible(scope: Scope, filter: ForumJournalFilter): Prisma.Sql {
    const list = (values: readonly string[]) => Prisma.join([...values]);
    const inSections = Prisma.sql`COALESCE(t."forumId", s."forumId", f."id") IN (${Prisma.join(scope.forums)})`;
    const content = (actions: readonly string[]) =>
      Prisma.sql`(a."action" IN (${list(actions)}) AND ${inSections})`;
    // Events about members and the whole forum belong to no section.
    const unscoped = filter.forumId === null;
    const people =
      scope.people && unscoped
        ? Prisma.sql`a."action" IN (${list(USER_ACTIONS)})`
        : Prisma.sql`FALSE`;
    const settings = Prisma.join(
      [
        content(SECTION_SETTING_ACTIONS),
        ...(scope.wholeForum && unscoped
          ? [Prisma.sql`a."action" IN (${list(GLOBAL_SETTING_ACTIONS)})`]
          : []),
      ],
      ' OR ',
    );
    const forumEvents = [...TOPIC_ACTIONS, ...POST_ACTIONS];
    switch (filter.kind) {
      case 'TOPICS':
        return content(TOPIC_ACTIONS);
      case 'POSTS':
        return content(POST_ACTIONS);
      case 'USERS':
        return people;
      case 'SYSTEM':
        return Prisma.sql`((${content(forumEvents)}
          AND (a."actorType"::text = 'SYSTEM' OR a."action" = ${AUTO_HIDDEN}))
          OR ${settings})`;
      default:
        return Prisma.sql`(${content(forumEvents)} OR ${people} OR ${settings})`;
    }
  }

  private where(scope: Scope, filter: ForumJournalFilter): Prisma.Sql {
    const parts: Prisma.Sql[] = [
      this.visible(scope, filter),
      // A member removing their own reply is not a moderation action.
      Prisma.sql`COALESCE(a."metadata"->>'byAuthor', 'false') <> 'true'`,
    ];
    if (filter.action) {
      parts.push(
        Prisma.sql`a."action" IN (${`forum.${filter.action}`}, ${`moderation.${filter.action}`})`,
      );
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

  private async scope(
    viewerId: string,
    forumId: string | null,
  ): Promise<Scope> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const moderated = await this.topics.moderatedForumIds(viewer);
    if (moderated.length === 0) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only moderators can open the journal.',
      );
    }
    if (forumId !== null && !moderated.includes(forumId)) {
      throw new ForumCommandError('NOT_FOUND', 'Forum was not found.');
    }
    return {
      forums: forumId === null ? moderated : [forumId],
      people: viewer.canViewSanctions === true,
      wholeForum: viewer.seesAllCategories || viewer.moderatesAllCategories,
    };
  }
}

const SOURCE = Prisma.sql`
  FROM "audit_records" a
  LEFT JOIN "forum_posts" p
    ON a."targetType" = 'ForumPost' AND p."id" = a."targetId"
  LEFT JOIN "forum_submissions" s
    ON a."targetType" = 'ForumSubmission' AND s."id" = a."targetId"
  LEFT JOIN "forums" f
    ON a."targetType" = 'Forum' AND f."id" = a."targetId"
  LEFT JOIN "forum_topics" t ON t."id" = COALESCE(
    p."topicId",
    s."topicId",
    CASE WHEN a."targetType" = 'ForumTopic' THEN a."targetId" END
  )`;

const shortAction = (action: string) =>
  action.replace(/^(forum|moderation)\./, '');

function settingChange(
  action: string,
  data: Record<string, unknown>,
): string | null {
  const settings: readonly string[] = [
    ...SECTION_SETTING_ACTIONS,
    ...GLOBAL_SETTING_ACTIONS,
  ];
  if (!settings.includes(action)) return null;
  const pairs = SETTING_FIELDS.flatMap((field) => {
    const value = data[field];
    return ['string', 'number', 'boolean'].includes(typeof value)
      ? [`${field}=${String(value)}`]
      : [];
  });
  return pairs.join(';') || null;
}
