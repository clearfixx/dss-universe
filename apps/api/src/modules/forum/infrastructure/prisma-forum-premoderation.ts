/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-premoderation.ts
 *
 * 🎯 Purpose:
 * The premoderation setting of a forum and the queue of waiting posts:
 * submitting, the author's own list, and approval or rejection.
 *
 * 🧠 Responsibilities:
 * • validates a submission with the ordinary creation checks;
 * • publishes an approved one through the ordinary creation path, as its
 *   author;
 * • keeps a rejected one visible to its author with the reason;
 * • keeps a new topic's tags and poll and adds them after approval.
 *
 * ⚠️ Important:
 * The author's IP and User-Agent are kept only until a decision. Approval
 * claims the row first, so two moderators cannot publish it twice. Tags and a
 * poll are added after publication: if one can no longer be added, the topic
 * stays published and the failure is audited.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import type { PollDraft } from '@api/modules/interactions';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import type { ForumClientInfo } from '../domain/forum-network.rules';
import {
  ForumHeldForReview,
  PENDING_SUBMISSIONS_PER_AUTHOR,
  PREMODERATION_MAX_THRESHOLD,
  type ForumPremoderationMode,
} from '../domain/forum-premoderation.rules';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import type { ForumTopicKind } from '../domain/types/forum-topic.type';
import { ForumCurationService } from './prisma-forum-curation';
import { ForumTopicsService } from './prisma-forum-topics';

const REASON_MAX = 500;
const QUEUE_WINDOW = 200;
const EXCERPT_LENGTH = 200;

export type ForumSubmissionDraft =
  | {
      forumId: string;
      kind: ForumTopicKind;
      title: string;
      documentJson: string;
      tagIds?: string[];
      poll?: PollDraft | null;
    }
  | {
      topicId: string;
      documentJson: string;
      replyToNumber: number | null;
      quotedNumbers: number[];
    };

export type ForumSubmissionView = {
  id: string;
  forumId: string;
  forumTitle: string;
  topicId: string | null;
  /** The new topic's title, or the title of the topic replied to. */
  title: string;
  authorId: string;
  status: 'PENDING' | 'REJECTED';
  documentJson: string;
  excerpt: string;
  /** Labels of the tags a new topic will get. */
  tags: string[];
  poll: PollDraft | null;
  createdAt: Date;
  rejectionReason: string | null;
};

const SELECT = {
  id: true,
  forumId: true,
  topicId: true,
  authorId: true,
  status: true,
  payload: true,
  excerpt: true,
  createdAt: true,
  rejectionReason: true,
  forum: { select: { title: true } },
} satisfies Prisma.ForumSubmissionSelect;
type Row = Prisma.ForumSubmissionGetPayload<{ select: typeof SELECT }>;

const draftOf = (row: Pick<Row, 'payload'>) =>
  row.payload as unknown as ForumSubmissionDraft;

@Injectable()
export class ForumPremoderationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
    private readonly curation: ForumCurationService,
  ) {}

  async setting(
    forumId: string,
  ): Promise<{ mode: ForumPremoderationMode; threshold: number }> {
    const row = await this.prisma.forumPremoderation.findUnique({
      where: { forumId },
      select: { mode: true, threshold: true },
    });
    return row ?? { mode: 'OFF', threshold: 5 };
  }

  async setSetting(
    actorId: string,
    forumId: string,
    mode: ForumPremoderationMode,
    threshold: number,
  ) {
    const actor = await this.viewer(actorId);
    if (!actor.seesAllCategories) this.denied();
    if (
      !Number.isInteger(threshold) ||
      threshold < 1 ||
      threshold > PREMODERATION_MAX_THRESHOLD
    ) {
      this.invalid(`The threshold is 1 to ${PREMODERATION_MAX_THRESHOLD}.`);
    }
    if (!(await this.prisma.forum.count({ where: { id: forumId } }))) {
      this.notFound('Forum');
    }
    await this.prisma.$transaction(async (tx) => {
      if (mode === 'OFF') {
        await tx.forumPremoderation.deleteMany({ where: { forumId } });
      } else {
        await tx.forumPremoderation.upsert({
          where: { forumId },
          create: { forumId, mode, threshold },
          update: { mode, threshold },
        });
      }
      await this.record(
        tx,
        actorId,
        'Forum',
        forumId,
        'forum.premoderation_set',
        {
          mode,
          threshold,
        },
      );
    });
    return this.setting(forumId);
  }

  /** Stores a post that has to wait; refuses one that would not. */
  async submit(
    authorId: string,
    draft: ForumSubmissionDraft,
    client?: ForumClientInfo,
  ): Promise<string> {
    const { forumId, excerpt } = await this.check(authorId, draft);
    const payload =
      'topicId' in draft
        ? draft
        : {
            ...draft,
            ...(await this.curation.checkNewTopicExtras(forumId, {
              tagIds: draft.tagIds ?? [],
              poll: draft.poll ?? null,
            })),
          };
    const id = randomUUID();
    await this.prisma.$transaction(async (tx) => {
      // Serialises one author's submissions, so the cap holds.
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${authorId} FOR UPDATE`;
      const waiting = await tx.forumSubmission.count({
        where: { authorId, status: 'PENDING' },
      });
      if (waiting >= PENDING_SUBMISSIONS_PER_AUTHOR) {
        throw new ForumCommandError(
          'RATE_LIMITED',
          `At most ${PENDING_SUBMISSIONS_PER_AUTHOR} posts may wait for approval.`,
        );
      }
      await tx.forumSubmission.create({
        data: {
          id,
          forumId,
          topicId: 'topicId' in draft ? draft.topicId : null,
          authorId,
          payload,
          excerpt,
          ipAddress: client?.ipAddress ?? null,
          userAgent: client?.userAgent ?? null,
        },
      });
    });
    return id;
  }

  /** The author changes a post that is still waiting. */
  async revise(
    authorId: string,
    id: string,
    documentJson: string,
  ): Promise<boolean> {
    const row = await this.own(authorId, id);
    const draft = { ...draftOf(row), documentJson };
    const { excerpt } = await this.check(authorId, draft);
    const updated = await this.prisma.forumSubmission.updateMany({
      where: { id, authorId, status: 'PENDING' },
      data: { payload: draft, excerpt },
    });
    if (updated.count !== 1) this.decided();
    return true;
  }

  /** The author takes back a waiting post or clears a rejected one. */
  async withdraw(authorId: string, id: string): Promise<boolean> {
    const removed = await this.prisma.forumSubmission.deleteMany({
      where: { id, authorId, status: { in: ['PENDING', 'REJECTED'] } },
    });
    if (removed.count !== 1) this.notFound('Submission');
    return true;
  }

  async mine(
    authorId: string,
    scope: { forumId?: string | null; topicId?: string | null },
  ): Promise<ForumSubmissionView[]> {
    const rows = await this.prisma.forumSubmission.findMany({
      where: {
        authorId,
        status: { in: ['PENDING', 'REJECTED'] },
        ...(scope.topicId ? { topicId: scope.topicId } : {}),
        // A forum page lists its waiting new topics.
        ...(scope.forumId ? { forumId: scope.forumId, topicId: null } : {}),
      },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: 20,
      select: SELECT,
    });
    return this.views(rows);
  }

  /** Waiting posts of forums the actor may moderate, oldest first. */
  async queue(
    actorId: string,
    limit: number,
  ): Promise<{ total: number; items: ForumSubmissionView[] }> {
    const viewer = await this.viewer(actorId);
    const rows = await this.prisma.forumSubmission.findMany({
      where: { status: 'PENDING' },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: QUEUE_WINDOW,
      select: SELECT,
    });
    const allowed = new Map<string, boolean>();
    const mine: Row[] = [];
    for (const row of rows) {
      let may = allowed.get(row.forumId);
      if (may === undefined) {
        may = await this.moderates(viewer, row.forumId);
        allowed.set(row.forumId, may);
      }
      if (may) mine.push(row);
    }
    return {
      total: mine.length,
      items: await this.views(mine.slice(0, limit)),
    };
  }

  async approve(actorId: string, id: string): Promise<{ postId: string }> {
    const row = await this.decidable(actorId, id);
    const claimed = await this.prisma.forumSubmission.updateMany({
      where: { id, status: 'PENDING' },
      data: { status: 'PUBLISHING' },
    });
    if (claimed.count !== 1) this.decided();
    let postId: string;
    let topicId: string | null = null;
    const draft = draftOf(row);
    try {
      const client = {
        ipAddress: row.ipAddress,
        userAgent: row.userAgent,
      };
      if ('topicId' in draft) {
        postId = (
          await this.topics.reply(row.authorId, draft, client, 'approve')
        ).id;
      } else {
        const created = await this.topics.createTopic(
          row.authorId,
          draft,
          client,
          'approve',
        );
        postId = created.firstPostId;
        topicId = created.topic.id;
      }
    } catch (error) {
      // The post stays in the queue with nothing published.
      await this.prisma.forumSubmission.updateMany({
        where: { id, status: 'PUBLISHING' },
        data: { status: 'PENDING' },
      });
      throw error;
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.forumSubmission.update({
        where: { id },
        data: {
          status: 'APPROVED',
          decidedById: actorId,
          decidedAt: new Date(),
          publishedPostId: postId,
          ipAddress: null,
          userAgent: null,
        },
      });
      await this.record(
        tx,
        actorId,
        'ForumSubmission',
        id,
        'forum.submission_approved',
        { postId },
      );
    });
    if (topicId && !('topicId' in draft)) {
      await this.addExtras(actorId, id, row, topicId, draft);
    }
    return { postId };
  }

  /** Adds what the author chose, as the author; never undoes publication. */
  private async addExtras(
    actorId: string,
    submissionId: string,
    row: Pick<Row, 'authorId' | 'forumId'>,
    topicId: string,
    draft: { tagIds?: string[]; poll?: PollDraft | null },
  ) {
    const failed: string[] = [];
    const chosen = draft.tagIds ?? [];
    if (chosen.length) {
      try {
        // A tag retired while the post waited is left out.
        const tagIds = await this.curation.activeTagIds(row.forumId, chosen);
        if (tagIds.length !== chosen.length) failed.push('retired-tags');
        if (tagIds.length) {
          await this.curation.setTopicTags(row.authorId, topicId, tagIds);
        }
      } catch {
        failed.push('tags');
      }
    }
    if (draft.poll) {
      try {
        await this.curation.attachPoll(row.authorId, topicId, draft.poll);
      } catch {
        failed.push('poll');
      }
    }
    if (!failed.length) return;
    await this.prisma.$transaction((tx) =>
      this.record(
        tx,
        actorId,
        'ForumSubmission',
        submissionId,
        'forum.submission_extras_failed',
        { topicId, failed: failed.join(',') },
      ),
    );
  }

  async reject(actorId: string, id: string, reason: string): Promise<boolean> {
    await this.decidable(actorId, id);
    const text = reason.trim();
    if (text.length < 3 || text.length > REASON_MAX) {
      this.invalid(`The reason has 3 to ${REASON_MAX} characters.`);
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.forumSubmission.updateMany({
        where: { id, status: 'PENDING' },
        data: {
          status: 'REJECTED',
          rejectionReason: text,
          decidedById: actorId,
          decidedAt: new Date(),
          ipAddress: null,
          userAgent: null,
        },
      });
      if (updated.count !== 1) this.decided();
      await this.record(
        tx,
        actorId,
        'ForumSubmission',
        id,
        'forum.submission_rejected',
        { reason: text },
      );
    });
    return true;
  }

  /** Runs every creation check without creating anything. */
  private async check(
    authorId: string,
    draft: ForumSubmissionDraft,
  ): Promise<{ forumId: string; excerpt: string }> {
    try {
      if ('topicId' in draft) {
        await this.topics.reply(authorId, draft, undefined, 'submit');
      } else {
        await this.topics.createTopic(authorId, draft, undefined, 'submit');
      }
    } catch (error) {
      if (!(error instanceof ForumHeldForReview)) throw error;
      const forumId =
        'topicId' in draft
          ? (
              await this.prisma.forumTopic.findUniqueOrThrow({
                where: { id: draft.topicId },
                select: { forumId: true },
              })
            ).forumId
          : draft.forumId;
      return { forumId, excerpt: textOf(draft.documentJson) };
    }
    // `submit` never publishes, so reaching this line is a defect.
    throw new Error('A submission check must not create content.');
  }

  private async own(authorId: string, id: string): Promise<Row> {
    const row = await this.prisma.forumSubmission.findFirst({
      where: { id, authorId, status: 'PENDING' },
      select: SELECT,
    });
    if (!row) this.notFound('Submission');
    return row;
  }

  private async decidable(actorId: string, id: string) {
    const viewer = await this.viewer(actorId);
    const row = await this.prisma.forumSubmission.findUnique({
      where: { id },
      select: {
        ...SELECT,
        ipAddress: true,
        userAgent: true,
      },
    });
    if (!row) this.notFound('Submission');
    if (!(await this.moderates(viewer, row.forumId))) this.denied();
    if (row.status !== 'PENDING') this.decided();
    return row;
  }

  private async moderates(
    viewer: ForumViewerFacts,
    forumId: string,
  ): Promise<boolean> {
    try {
      const forum = await this.topics.visibleForumFor(forumId, viewer);
      return await this.topics.isModerator(viewer, forum.categoryId, forum);
    } catch (error) {
      if (error instanceof ForumCommandError) return false;
      throw error;
    }
  }

  private async views(rows: readonly Row[]): Promise<ForumSubmissionView[]> {
    const topicIds = rows.flatMap(({ topicId }) => (topicId ? [topicId] : []));
    const titles = new Map(
      (topicIds.length
        ? await this.prisma.forumTopic.findMany({
            where: { id: { in: topicIds } },
            select: { id: true, title: true },
          })
        : []
      ).map(({ id, title }) => [id, title]),
    );
    const chosen = rows.flatMap((row) => {
      const draft = draftOf(row);
      return 'topicId' in draft ? [] : (draft.tagIds ?? []);
    });
    const labels = new Map(
      (chosen.length
        ? await this.prisma.forumTag.findMany({
            where: { id: { in: chosen } },
            select: { id: true, label: true },
          })
        : []
      ).map(({ id, label }) => [id, label]),
    );
    return rows.map((row) => {
      const draft = draftOf(row);
      return {
        id: row.id,
        forumId: row.forumId,
        forumTitle: row.forum.title,
        topicId: row.topicId,
        title:
          'title' in draft
            ? draft.title
            : (titles.get(row.topicId ?? '') ?? ''),
        authorId: row.authorId,
        status: row.status as 'PENDING' | 'REJECTED',
        documentJson: draft.documentJson,
        excerpt: row.excerpt,
        tags: ('topicId' in draft ? [] : (draft.tagIds ?? [])).flatMap(
          (tagId) => labels.get(tagId) ?? [],
        ),
        poll: 'topicId' in draft ? null : (draft.poll ?? null),
        createdAt: row.createdAt,
        rejectionReason: row.rejectionReason,
      };
    });
  }

  private async viewer(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) this.denied();
    return viewer;
  }

  private record(
    tx: TransactionClient,
    actorId: string,
    targetType: string,
    targetId: string,
    action: string,
    metadata: Record<string, string | number>,
  ) {
    return this.audit.append(tx, {
      action,
      actorType: 'USER',
      actorId,
      targetType,
      targetId,
      metadata,
    });
  }

  private denied(): never {
    throw new ForumCommandError('ACCESS_DENIED', 'Insufficient permissions.');
  }

  private invalid(message: string): never {
    throw new ForumCommandError('INVALID_INPUT', message);
  }

  private notFound(target: string): never {
    throw new ForumCommandError('NOT_FOUND', target + ' was not found.');
  }

  private decided(): never {
    throw new ForumCommandError(
      'CONFLICT',
      'This post is no longer waiting for approval.',
    );
  }
}

/** The words of a stored document, for the moderator's list. */
function textOf(documentJson: string): string {
  const parts: string[] = [];
  const visit = (node: { text?: unknown; content?: unknown[] }) => {
    if (typeof node.text === 'string') parts.push(node.text);
    node.content?.forEach((child) => visit(child as typeof node));
  };
  try {
    const parsed = JSON.parse(documentJson) as { content?: object };
    if (parsed.content) visit(parsed.content);
  } catch {
    return '';
  }
  return parts.join(' ').replace(/\s+/g, ' ').trim().slice(0, EXCERPT_LENGTH);
}
