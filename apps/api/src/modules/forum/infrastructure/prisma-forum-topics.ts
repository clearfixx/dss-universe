/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-topics.ts
 *
 * 🎯 Purpose:
 * Implements CH-1a: topics, numbered posts, immutable revisions, edit windows,
 * close/reopen, the global posting cooldown and owner interaction decisions.
 *
 * ⚠️ Important:
 * • replies lock the topic row so post numbers stay gap-free and unique;
 * • the 60-second cooldown is one atomic conditional upsert;
 * • media and Content Gate nodes are rejected until CH-3 delivers ownership
 *   checks and server-side redaction for Forum.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { mentionedMemberIds } from '../domain/forum-mention.rules';
import { FORUM_MENTIONS, type ForumMentions } from './forum-mentions.port';
import { normalizeTopicTagIds } from '../domain/forum-curation.rules';
import { randomUUID } from 'node:crypto';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { collectEditorMediaIds } from '@dss/editor';
import { Prisma, type ForumPost, type ForumTopic } from '@prisma/client';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import {
  EDITOR_DELIVERY_READER,
  EDITOR_VIEWER_DOCUMENT_PROJECTOR,
  type EditorDeliveryReader,
  type EditorViewerDocumentProjector,
  EDITOR_DOCUMENT_NORMALIZER,
  type EditorDocumentNormalizer,
  type ValidatedEditorDocument,
} from '@api/modules/editor';
import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import type { ForumInteractionDecisions } from '../contracts/forum-interaction-decisions.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { canSeeCategory } from '../domain/forum-structure.rules';
import {
  DEFAULT_FORUM_RANKING,
  topPeriodStart,
  type ForumTopPeriod,
} from '../domain/forum-rating.rules';
import {
  canCloseTopic,
  canEditPost,
  canReopenTopic,
  normalizePostReferences,
  normalizeTopicTitle,
} from '../domain/forum-topic.rules';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import {
  FORUM_POSTING_COOLDOWN_SECONDS,
  type ForumPage,
  type ForumModerationActionView,
  type ForumModerationOverview,
  type ForumPostView,
  type ForumTopicKind,
  type ForumStaffNoteView,
  type ForumTopicFacets,
  type ForumTopicFilter,
  type ForumViewerCollection,
  type ForumTopicScope,
  type ForumReplySort,
  type ForumTopicSort,
  type ForumTopicState,
  type ForumTopicSummary,
} from '../domain/types/forum-topic.type';
import { ForumStructureService } from './prisma-forum-structure';
import { ForumAccessPolicy } from './forum-access.policy';
import {
  atLeastRole,
  viewerRole,
  type ForumAccessGrant,
  type ForumAccessRole,
} from '../domain/forum-access.rules';
import {
  gateBlockKinds,
  isGatedFile,
} from '../domain/forum-section-limits.rules';
import {
  normalizeClientInfo,
  type ForumClientInfo,
} from '../domain/forum-network.rules';
import {
  ForumHeldForReview,
  isHeld,
  type ForumCreationMode,
} from '../domain/forum-premoderation.rules';
import { FORUM_POST_MEDIA, type ForumPostMedia } from './forum-post-media.port';

const PRODUCER = 'dss.api.forum';
const TOPIC_KIND = 'forum.topic';
const MAX_PAGE = 50;
const MODERATION_RECENT_LIMIT = 10;
const MODERATION_SCAN_WINDOW = 200;
const MODERATION_AUDIT_ACTIONS = [
  'forum.post_deleted',
  'forum.post_hidden',
  'forum.post_restored',
  'forum.post_purged',
  'forum.topic_trashed',
  'forum.topic_purged',
  'forum.topic_restored',
  'forum.topic_archived',
  'forum.topic_unarchived',
  'forum.topic_pinned',
  'forum.topic_unpinned',
  'forum.topic_moved',
  'forum.topic_split',
  'forum.topic_reopened',
] as const;
const MEDIA_NODES = new Set(['mediaReference', 'attachment']);
const GATE_NODE = 'contentGate';
/** A hidden block, or a file with its own conditions. */
const isGated = (type: string, node: unknown) =>
  type === GATE_NODE || isGatedFile(node);

type SectionScope = {
  id: string;
  parentId: string | null;
  allowTopics: boolean;
  allowReplies: boolean;
  allowPolls: boolean;
  allowAttachments: boolean;
  pinnedLimit: number | null;
  attachmentMaxMb: number | null;
  attachmentFormats: string[];
  gateViewRole: ForumAccessRole;
  gateCreateRole: ForumAccessRole;
  gateBlockTypes: string[];
  grant: ForumAccessGrant;
};

type VisibleTopic = {
  topic: ForumTopic;
  categoryId: string;
  allowsGatedContent: boolean;
  viewer: ForumViewerFacts;
  forum: SectionScope;
};

@Injectable()
export class ForumTopicsService implements ForumInteractionDecisions {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    @Inject(EDITOR_DOCUMENT_NORMALIZER)
    private readonly editor: EditorDocumentNormalizer,
    private readonly structure: ForumStructureService,
    @Inject(EDITOR_DELIVERY_READER)
    private readonly gateAccess: EditorDeliveryReader,
    @Inject(EDITOR_VIEWER_DOCUMENT_PROJECTOR)
    private readonly projector: EditorViewerDocumentProjector,
    // Optional: without Media wiring, posts with media are rejected (pre-CH-3c).
    @Optional()
    @Inject(FORUM_POST_MEDIA)
    private readonly media?: ForumPostMedia,
    // Optional: without Notifications wiring, mentions notify nobody.
    @Optional()
    @Inject(FORUM_MENTIONS)
    private readonly mentions?: ForumMentions,
  ) {}

  private policy?: ForumAccessPolicy;
  /** Section role matrices (created lazily; no extra DI dependency). */
  private get access(): ForumAccessPolicy {
    return (this.policy ??= new ForumAccessPolicy(this.prisma));
  }

  async createTopic(
    actorId: string,
    input: {
      forumId: string;
      kind: ForumTopicKind;
      title: string;
      documentJson: string;
      /** Part of writing the topic, so no editing right is needed. */
      tagIds?: string[] | null;
    },
    client?: ForumClientInfo,
    mode: ForumCreationMode = 'publish',
  ): Promise<{ topic: ForumTopicSummary; firstPostId: string }> {
    const viewer = await this.authenticated(actorId);
    const forum = await this.visibleForum(input.forumId, viewer);
    // A read-only section stays open to the team that runs it.
    const closed =
      !forum.allowTopics &&
      !(await this.isModerator(viewer, forum.categoryId, forum));
    if (closed || !forum.grant.createTopics) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'New topics are not accepted in this section.',
      );
    }
    const title = normalizeTopicTitle(input.title);
    const tagIds = await this.offeredTags(forum.id, input.tagIds ?? []);
    const content = this.content(
      input.documentJson,
      'topic',
      forum.allowsGatedContent,
    );
    await this.requireDocumentAccess(actorId, content.document, true);
    this.requireGateRules(viewer, forum, content.document);
    const mediaIds = await this.attachableMedia(actorId, content.document, []);
    this.requireAttachmentsAllowed(forum, mediaIds);
    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    await this.requireNotHeld(mode, viewer, forum.categoryId, forum);
    // An approved post was written earlier: no cooldown applies to it.
    const exempt =
      mode === 'approve' ||
      (await this.cooldownExempt(viewer, forum.categoryId));
    const topicId = randomUUID();
    const postId = randomUUID();
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      await this.cooldown(tx, actorId, now, exempt);
      const targetId = randomUUID();
      await tx.interactionTarget.create({
        data: {
          id: targetId,
          kind: TOPIC_KIND,
          ownerModule: 'forum',
          ownerType: 'ForumTopic',
          ownerId: topicId,
        },
      });
      await tx.forumTopic.create({
        data: {
          id: topicId,
          forumId: forum.id,
          interactionTargetId: targetId,
          authorId: actorId,
          kind: input.kind,
          title,
          lastPostAt: now,
          lastPostAuthorId: actorId,
          createdAt: now,
        },
      });
      await this.insertPost(tx, {
        id: postId,
        topicId,
        number: 1,
        authorId: actorId,
        content,
        replyToNumber: null,
        quotedNumbers: [],
        createdAt: now,
      });
      await this.captureNetwork(tx, postId, client);
      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.syncMentions(tx, postId, actorId, content.document);
      await this.record(tx, actorId, 'ForumTopic', topicId, 'topic.created', {
        forumId: forum.id,
        categoryId: forum.categoryId,
        kind: input.kind,
        firstPostId: postId,
        authorId: actorId,
        title,
      });
      if (tagIds.length) {
        await tx.forumTopicTag.createMany({
          data: tagIds.map((tagId) => ({ topicId, tagId })),
        });
        await this.record(tx, actorId, 'ForumTopic', topicId, 'tags.set', {
          tagIds,
        });
      }
    });
    return { topic: await this.summary(topicId), firstPostId: postId };
  }

  async reply(
    actorId: string,
    input: {
      topicId: string;
      documentJson: string;
      replyToNumber: number | null;
      quotedNumbers: number[];
    },
    client?: ForumClientInfo,
    mode: ForumCreationMode = 'publish',
  ): Promise<ForumPostView> {
    const viewer = await this.authenticated(actorId);
    const { categoryId, allowsGatedContent, forum, topic } =
      await this.visibleTopic(input.topicId, viewer);
    const closed =
      !forum.allowReplies &&
      !(await this.isModerator(viewer, categoryId, forum));
    if (closed || !forum.grant.reply) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Replies are not accepted in this section.',
      );
    }
    const content = this.content(
      input.documentJson,
      'reply',
      allowsGatedContent,
    );
    await this.requireDocumentAccess(actorId, content.document, true);
    this.requireGateRules(viewer, forum, content.document);
    const mediaIds = await this.attachableMedia(actorId, content.document, []);
    this.requireAttachmentsAllowed(forum, mediaIds);
    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    // A reply that could never be published must not wait in the queue.
    if (mode === 'submit' && topic.state !== 'OPEN') {
      throw new ForumCommandError(
        'CONFLICT',
        'Replies are allowed only in open topics.',
      );
    }
    await this.requireNotHeld(mode, viewer, categoryId, forum);
    const exempt =
      mode === 'approve' || (await this.cooldownExempt(viewer, categoryId));
    const postId = randomUUID();
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const [locked] = await tx.$queryRaw<
        Array<{ state: string; lastPostNumber: number }>
      >`SELECT "state", "lastPostNumber" FROM "forum_topics" WHERE "id" = ${input.topicId} FOR UPDATE`;
      if (!locked) this.notFound('Topic');
      if (locked.state !== 'OPEN') {
        throw new ForumCommandError(
          'CONFLICT',
          'Replies are allowed only in open topics.',
        );
      }
      const number = locked.lastPostNumber + 1;
      const references = normalizePostReferences(
        input.replyToNumber,
        input.quotedNumbers,
        number,
      );
      await this.cooldown(tx, actorId, now, exempt);
      await this.insertPost(tx, {
        id: postId,
        topicId: input.topicId,
        number,
        authorId: actorId,
        content,
        ...references,
        createdAt: now,
      });
      await this.captureNetwork(tx, postId, client);
      await tx.forumTopic.update({
        where: { id: input.topicId },
        data: {
          postCount: { increment: 1 },
          lastPostNumber: number,
          lastPostAt: now,
          lastPostAuthorId: actorId,
        },
      });
      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.syncMentions(tx, postId, actorId, content.document);
      await this.record(tx, actorId, 'ForumPost', postId, 'post.created', {
        topicId: input.topicId,
        number,
        replyToNumber: references.replyToNumber,
        authorId: actorId,
      });
      await this.recordSubscriptionNotifications(
        tx,
        postId,
        input.topicId,
        actorId,
      );
    });
    return this.postView(
      await this.prisma.forumPost.findUniqueOrThrow({ where: { id: postId } }),
      false,
      [],
    );
  }

  async editPost(
    actorId: string,
    input: {
      postId: string;
      expectedRevision: number;
      documentJson: string;
      title?: string | null;
    },
  ): Promise<ForumPostView> {
    const viewer = await this.authenticated(actorId);
    const post = await this.prisma.forumPost.findUnique({
      where: { id: input.postId },
    });
    if (!post) this.notFound('Post');
    const { topic, categoryId, allowsGatedContent, forum } =
      await this.visibleTopic(post.topicId, viewer);
    const actor = {
      id: actorId,
      moderator: await this.isModerator(viewer, categoryId, forum),
    };
    if (!this.mayEditPost(topic, post, actor, forum.grant)) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'You can no longer edit this post.',
      );
    }
    if (input.title != null && post.number !== 1) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'Only the first post can change the topic title.',
      );
    }
    const title = input.title != null ? normalizeTopicTitle(input.title) : null;
    const content = this.content(
      input.documentJson,
      post.number === 1 ? 'topic' : 'reply',
      allowsGatedContent,
    );
    // Editing must never silently drop hidden blocks the editor cannot read.
    const unlocked = viewer.seesAllCategories || post.authorId === actorId;
    await this.requireDocumentAccess(actorId, post.document, unlocked);
    await this.requireDocumentAccess(actorId, content.document, unlocked);
    this.requireGateRules(viewer, forum, content.document);
    // Files the post already references stay; only new ones need the actor's access.
    const referenced = this.media
      ? await this.media.activeMediaIds(post.id)
      : [];
    const mediaIds = await this.attachableMedia(
      actorId,
      content.document,
      referenced,
    );
    this.requireAttachmentsAllowed(
      forum,
      mediaIds.filter((id) => !referenced.includes(id)),
    );
    await this.requireAttachmentLimits(actorId, forum, mediaIds, referenced);
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const nextRevision = input.expectedRevision + 1;
      const updated = await tx.forumPost.updateMany({
        where: {
          id: post.id,
          revision: input.expectedRevision,
          state: 'VISIBLE',
        },
        data: {
          document: content.document as unknown as Prisma.InputJsonValue,
          plainText: content.plainText,
          searchText: content.searchText,
          revision: nextRevision,
          editedAt: now,
          lastEditorId: actorId,
        },
      });
      if (updated.count !== 1) {
        throw new ForumCommandError(
          'CONFLICT',
          'The post changed since you opened it.',
        );
      }
      await tx.forumPostRevision.create({
        data: {
          postId: post.id,
          revision: nextRevision,
          document: content.document as unknown as Prisma.InputJsonValue,
          plainText: content.plainText,
          editorId: actorId,
          createdAt: now,
        },
      });
      if (title !== null) {
        await tx.forumTopic.update({
          where: { id: topic.id },
          data: { title },
        });
      }
      await this.syncMedia(tx, post.id, actorId, mediaIds, true);
      await this.syncMentions(tx, post.id, actorId, content.document);
      await this.record(tx, actorId, 'ForumPost', post.id, 'post.edited', {
        topicId: topic.id,
        number: post.number,
        revision: nextRevision,
        byModerator: actor.moderator && actorId !== post.authorId,
      });
    });
    const staffNotes = await this.staffNotes([post.id]);
    return this.postView(
      await this.prisma.forumPost.findUniqueOrThrow({ where: { id: post.id } }),
      false,
      staffNotes.get(post.id) ?? [],
    );
  }

  async closeTopic(
    actorId: string,
    topicId: string,
  ): Promise<ForumTopicSummary> {
    return this.transition(actorId, topicId, 'CLOSED');
  }

  async reopenTopic(
    actorId: string,
    topicId: string,
  ): Promise<ForumTopicSummary> {
    return this.transition(actorId, topicId, 'OPEN');
  }

  async topics(
    viewerId: string | null,
    forumId: string,
    sort: ForumTopicSort,
    page: number,
    limit: number,
    scope: ForumTopicScope = 'ACTIVE',
    topPeriod: ForumTopPeriod = 'WEEK',
    tagSlug: string | null = null,
    filter: ForumTopicFilter = 'ALL',
    kind: ForumTopicKind | null = null,
  ): Promise<ForumPage<ForumTopicSummary>> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const forum = await this.visibleForum(forumId, viewer);
    if (!forum.grant.read) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'You cannot read topics in this section.',
      );
    }
    if (filter === 'MINE' && !viewer.subjectId) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Sign in to see your own topics.',
      );
    }
    const filterWhere = this.filterWhere(filter, viewer.subjectId);
    if (
      scope === 'TRASHED' &&
      !(await this.isModerator(viewer, forum.categoryId, forum))
    ) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only moderators can open the trash.',
      );
    }
    const { skip, take, safePage } = this.paging(page, limit);
    const where: Prisma.ForumTopicWhereInput = {
      forumId,
      mergedIntoTopicId: null,
      state:
        scope === 'ACTIVE'
          ? { in: ['OPEN', 'CLOSED'] }
          : scope === 'ARCHIVED'
            ? 'ARCHIVED'
            : 'TRASHED',
      ...filterWhere,
      ...(kind ? { kind } : {}),
    };
    const since = sort === 'TOP' ? topPeriodStart(topPeriod, new Date()) : null;
    if (since) where.createdAt = { gte: since };
    if (tagSlug) where.tags = { some: { tag: { slug: tagSlug, forumId } } };
    const [rows, total] = await Promise.all([
      sort === 'HOT' || sort === 'TOP'
        ? this.rankedTopics(
            forumId,
            scope === 'ACTIVE'
              ? ['OPEN', 'CLOSED']
              : [scope === 'ARCHIVED' ? 'ARCHIVED' : 'TRASHED'],
            since,
            tagSlug,
            sort,
            skip,
            take,
            filter,
            viewer.subjectId,
            kind,
          )
        : this.prisma.forumTopic.findMany({
            where,
            orderBy: [
              { pinned: 'desc' },
              sort === 'NEW' ? { createdAt: 'desc' } : { lastPostAt: 'desc' },
              { id: 'desc' },
            ],
            skip,
            take,
          }),
      this.prisma.forumTopic.count({ where }),
    ]);
    const ids = rows.map(({ id }) => id);
    const reads = await this.readStates(viewer, ids);
    const tags = await this.topicTags(ids);
    return {
      items: rows.map((row) =>
        this.toSummary(
          row,
          viewer.subjectId ? (reads.get(row.id) ?? 0) : null,
          tags.get(row.id) ?? [],
        ),
      ),
      total,
      page: safePage,
      limit: take,
    };
  }

  /**
   * Forum trash (P1 B07): trashed topics of every section the viewer
   * moderates, most recently trashed first. Non-moderators are denied; a
   * section outside the viewer's moderation scope is reported as missing.
   */
  async trash(
    viewerId: string,
    page: number,
    limit: number,
    forumId: string | null = null,
    search: string | null = null,
  ): Promise<ForumPage<ForumTopicSummary>> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const moderated = await this.moderatedForumIds(viewer);
    if (moderated.length === 0) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only moderators can open the trash.',
      );
    }
    if (forumId !== null && !moderated.includes(forumId)) {
      this.notFound('Forum');
    }
    const term = search?.trim().slice(0, 100) ?? '';
    const { skip, take, safePage } = this.paging(page, limit);
    const where: Prisma.ForumTopicWhereInput = {
      forumId: { in: forumId !== null ? [forumId] : moderated },
      state: 'TRASHED',
      purgedAt: null,
      mergedIntoTopicId: null,
      ...(term ? { title: { contains: term, mode: 'insensitive' } } : {}),
    };
    const [rows, total] = await Promise.all([
      this.prisma.forumTopic.findMany({
        where,
        orderBy: [
          { trashedAt: { sort: 'desc', nulls: 'last' } },
          { id: 'desc' },
        ],
        skip,
        take,
      }),
      this.prisma.forumTopic.count({ where }),
    ]);
    const tags = await this.topicTags(rows.map(({ id }) => id));
    return {
      items: rows.map((row) =>
        this.toSummary(row, null, tags.get(row.id) ?? []),
      ),
      total,
      page: safePage,
      limit: take,
    };
  }

  /**
   * Moderator area overview (/community/moderation): sections in the
   * viewer's moderation scope, trash size and the latest moderator actions
   * on topics and posts of those sections. Non-moderators are denied.
   */
  async moderationOverview(viewerId: string): Promise<ForumModerationOverview> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const moderated = await this.moderatedForumIds(viewer);
    if (moderated.length === 0) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Only moderators can open the moderator area.',
      );
    }
    const scope = new Set(moderated);
    const [sections, trashCount, records] = await Promise.all([
      this.prisma.forum.findMany({
        where: { id: { in: moderated } },
        select: { id: true, title: true },
        orderBy: [{ position: 'asc' }, { title: 'asc' }],
      }),
      this.prisma.forumTopic.count({
        where: {
          forumId: { in: moderated },
          state: 'TRASHED',
          purgedAt: null,
          mergedIntoTopicId: null,
        },
      }),
      // Recent window; filtered to the viewer's scope below.
      this.prisma.auditRecord.findMany({
        where: { action: { in: [...MODERATION_AUDIT_ACTIONS] } },
        orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
        take: MODERATION_SCAN_WINDOW,
        select: {
          id: true,
          action: true,
          actorId: true,
          targetType: true,
          targetId: true,
          occurredAt: true,
        },
      }),
    ]);
    const postIds = records
      .filter((r) => r.targetType === 'ForumPost' && r.targetId)
      .map((r) => r.targetId!);
    const posts = await this.prisma.forumPost.findMany({
      where: { id: { in: postIds } },
      select: { id: true, topicId: true, number: true },
    });
    const postById = new Map(posts.map((p) => [p.id, p]));
    const topicIds = new Set<string>(posts.map((p) => p.topicId));
    for (const r of records) {
      if (r.targetType === 'ForumTopic' && r.targetId) topicIds.add(r.targetId);
    }
    const topics = await this.prisma.forumTopic.findMany({
      where: { id: { in: [...topicIds] } },
      select: { id: true, title: true, forumId: true },
    });
    const topicById = new Map(topics.map((t) => [t.id, t]));
    const recentActions: ForumModerationActionView[] = [];
    for (const r of records) {
      if (recentActions.length >= MODERATION_RECENT_LIMIT) break;
      const post =
        r.targetType === 'ForumPost' ? postById.get(r.targetId!) : null;
      const topic = topicById.get(
        post ? post.topicId : r.targetType === 'ForumTopic' ? r.targetId! : '',
      );
      if (!topic || !scope.has(topic.forumId)) continue;
      recentActions.push({
        id: r.id,
        action: r.action.replace(/^forum\./, '').replace('_', '.'),
        actorId: r.actorId,
        topicId: topic.id,
        topicTitle: topic.title,
        postNumber: post?.number ?? null,
        occurredAt: r.occurredAt,
      });
    }
    return {
      allSections: viewer.seesAllCategories || viewer.moderatesAllCategories,
      sections,
      trashCount,
      recentActions,
    };
  }

  /** Visible sections the viewer moderates (every one for supermoderators). */
  async moderatedForumIds(viewer: ForumViewerFacts): Promise<string[]> {
    if (viewer.subjectId === null) return [];
    const visible = await this.visibleForumIds(viewer);
    if (viewer.seesAllCategories || viewer.moderatesAllCategories) {
      return visible;
    }
    const [forums, assignments] = await Promise.all([
      this.prisma.forum.findMany({
        where: { id: { in: visible } },
        select: { id: true, parentId: true, categoryId: true },
      }),
      this.prisma.forumModeratorAssignment.findMany({
        where: { moderatorId: viewer.subjectId, revokedAt: null },
        select: { categoryId: true, forumId: true },
      }),
    ]);
    const grants = await this.access.grants(viewer, forums);
    const categories = new Set(
      assignments
        .filter(({ forumId }) => forumId === null)
        .map(({ categoryId }) => categoryId),
    );
    const sections = new Set(
      assignments.flatMap(({ forumId }) => (forumId ? [forumId] : [])),
    );
    return forums
      .filter(
        (forum) =>
          grants.get(forum.id)?.moderate === true ||
          categories.has(forum.categoryId) ||
          sections.has(forum.id) ||
          (forum.parentId !== null && sections.has(forum.parentId)),
      )
      .map(({ id }) => id);
  }

  /**
   * Topics across every forum the viewer can see (guests included), for hub
   * blocks such as "Needs help" (UNSOLVED) or "No replies yet" (NO_REPLIES).
   * Open and closed topics only; newest first or by last activity.
   */
  async discoverTopics(
    viewerId: string | null,
    filter: Exclude<ForumTopicFilter, 'MINE'>,
    sort: 'NEW' | 'LAST_ACTIVITY',
    page: number,
    limit: number,
  ): Promise<ForumPage<ForumTopicSummary>> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const { skip, take, safePage } = this.paging(page, limit);
    const where: Prisma.ForumTopicWhereInput = {
      forumId: { in: await this.visibleForumIds(viewer) },
      mergedIntoTopicId: null,
      state: { in: ['OPEN', 'CLOSED'] },
      ...this.filterWhere(filter, viewer.subjectId),
    };
    const [rows, total] = await Promise.all([
      this.prisma.forumTopic.findMany({
        where,
        orderBy: [
          sort === 'NEW' ? { createdAt: 'desc' } : { lastPostAt: 'desc' },
          { id: 'desc' },
        ],
        skip,
        take,
      }),
      this.prisma.forumTopic.count({ where }),
    ]);
    const ids = rows.map(({ id }) => id);
    const reads = await this.readStates(viewer, ids);
    const tags = await this.topicTags(ids);
    return {
      items: rows.map((row) =>
        this.toSummary(
          row,
          viewer.subjectId ? (reads.get(row.id) ?? 0) : null,
          tags.get(row.id) ?? [],
        ),
      ),
      total,
      page: safePage,
      limit: take,
    };
  }

  /**
   * Topics related to one the viewer can read: shared tag slugs (2 points
   * each) plus the same section (1 point); only live topics in forums the
   * viewer can see. Ties go to the most recent activity.
   */
  async similarTopics(
    viewerId: string | null,
    topicId: string,
    limit: number,
  ): Promise<ForumTopicSummary[]> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const { topic } = await this.visibleTopic(topicId, viewer);
    const forumIds = await this.visibleForumIds(viewer);
    if (forumIds.length === 0) return [];
    const take = Math.min(Math.max(1, Math.trunc(limit) || 1), 10);
    const ranked = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      WITH source_tags AS (
        SELECT g."slug" FROM "forum_topic_tags" tt
        JOIN "forum_tags" g ON g."id" = tt."tagId"
        WHERE tt."topicId" = ${topic.id}
      ),
      scored AS (
        SELECT t."id", t."lastPostAt",
          2 * (
            SELECT COUNT(DISTINCT g."slug")::int FROM "forum_topic_tags" tt
            JOIN "forum_tags" g ON g."id" = tt."tagId"
            WHERE tt."topicId" = t."id"
              AND g."slug" IN (SELECT "slug" FROM source_tags)
          ) + CASE WHEN t."forumId" = ${topic.forumId} THEN 1 ELSE 0 END AS score
        FROM "forum_topics" t
        WHERE t."id" <> ${topic.id}
          AND t."forumId" IN (${Prisma.join(forumIds)})
          AND t."mergedIntoTopicId" IS NULL
          AND t."state"::text IN ('OPEN', 'CLOSED', 'ARCHIVED')
      )
      SELECT "id" FROM scored WHERE score > 0
      ORDER BY score DESC, "lastPostAt" DESC, "id" DESC
      LIMIT ${take}
    `);
    if (ranked.length === 0) return [];
    const ids = ranked.map(({ id }) => id);
    const [rows, reads, tags] = await Promise.all([
      this.prisma.forumTopic.findMany({ where: { id: { in: ids } } }),
      this.readStates(viewer, ids),
      this.topicTags(ids),
    ]);
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.flatMap((id) => {
      const row = byId.get(id);
      return row
        ? [
            this.toSummary(
              row,
              viewer.subjectId ? (reads.get(id) ?? 0) : null,
              tags.get(id) ?? [],
            ),
          ]
        : [];
    });
  }

  /** Totals over the forums the viewer can see; trashed/merged never count. */
  async hubStats(viewerId: string | null): Promise<{
    forumCount: number;
    topicCount: number;
    postCount: number;
    participantCount: number;
  }> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const forumIds = await this.visibleForumIds(viewer);
    if (forumIds.length === 0) {
      return {
        forumCount: 0,
        topicCount: 0,
        postCount: 0,
        participantCount: 0,
      };
    }
    const [row] = await this.prisma.$queryRaw<
      Array<{ topics: bigint; posts: bigint; participants: bigint }>
    >`
      SELECT
        (SELECT COUNT(*) FROM "forum_topics" t
          WHERE t."forumId" IN (${Prisma.join(forumIds)})
            AND t."mergedIntoTopicId" IS NULL
            AND t."state"::text IN ('OPEN', 'CLOSED', 'ARCHIVED'))::bigint AS "topics",
        (SELECT COUNT(*) FROM "forum_posts" p JOIN "forum_topics" t ON t."id" = p."topicId"
          WHERE t."forumId" IN (${Prisma.join(forumIds)})
            AND t."mergedIntoTopicId" IS NULL
            AND t."state"::text IN ('OPEN', 'CLOSED', 'ARCHIVED')
            AND p."state" = 'VISIBLE')::bigint AS "posts",
        (SELECT COUNT(DISTINCT p."authorId") FROM "forum_posts" p JOIN "forum_topics" t ON t."id" = p."topicId"
          WHERE t."forumId" IN (${Prisma.join(forumIds)})
            AND t."mergedIntoTopicId" IS NULL
            AND t."state"::text IN ('OPEN', 'CLOSED', 'ARCHIVED')
            AND p."state" = 'VISIBLE')::bigint AS "participants"`;
    return {
      forumCount: forumIds.length,
      topicCount: Number(row?.topics ?? 0),
      postCount: Number(row?.posts ?? 0),
      participantCount: Number(row?.participants ?? 0),
    };
  }

  /**
   * Most used active tags over visible forums, merged by slug (each forum
   * curates its own tags, so one slug may exist in several forums).
   */
  async popularTags(
    viewerId: string | null,
    limit: number,
  ): Promise<Array<{ slug: string; label: string; topicCount: number }>> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const forumIds = await this.visibleForumIds(viewer);
    if (forumIds.length === 0) return [];
    const take = Math.min(50, Math.max(1, Math.trunc(limit) || 10));
    const rows = await this.prisma.$queryRaw<
      Array<{ slug: string; label: string; topics: bigint }>
    >`
      SELECT g."slug", MIN(g."label") AS "label", COUNT(DISTINCT tt."topicId")::bigint AS "topics"
      FROM "forum_tags" g
      JOIN "forum_topic_tags" tt ON tt."tagId" = g."id"
      JOIN "forum_topics" t ON t."id" = tt."topicId"
      WHERE g."forumId" IN (${Prisma.join(forumIds)})
        AND g."active"
        AND t."mergedIntoTopicId" IS NULL
        AND t."state"::text IN ('OPEN', 'CLOSED', 'ARCHIVED')
      GROUP BY g."slug"
      ORDER BY "topics" DESC, g."slug" ASC
      LIMIT ${take}`;
    return rows.map((row) => ({
      slug: row.slug,
      label: row.label,
      topicCount: Number(row.topics),
    }));
  }

  /**
   * Counts for one section's filter panel: by type and status among live
   * (open and closed) topics, archived topics, the viewer's own topics and
   * the number of distinct members with a visible post in a live topic.
   */
  async facets(
    viewerId: string | null,
    forumId: string,
  ): Promise<ForumTopicFacets> {
    const viewer = await this.viewers.read(viewerId, new Date());
    await this.visibleForum(forumId, viewer);
    const live: Prisma.ForumTopicWhereInput = {
      forumId,
      mergedIntoTopicId: null,
      state: { in: ['OPEN', 'CLOSED'] },
    };
    const count = (where: Prisma.ForumTopicWhereInput) =>
      this.prisma.forumTopic.count({ where: { ...live, ...where } });
    const [
      total,
      questions,
      accepted,
      unsolved,
      noReplies,
      closed,
      archived,
      mine,
      participants,
    ] = await Promise.all([
      count({}),
      count({ kind: 'QUESTION' }),
      count({ acceptedAnswerPostId: { not: null } }),
      count({ kind: 'QUESTION', acceptedAnswerPostId: null }),
      count({ postCount: 1 }),
      count({ state: 'CLOSED' }),
      this.prisma.forumTopic.count({
        where: { forumId, mergedIntoTopicId: null, state: 'ARCHIVED' },
      }),
      viewer.subjectId ? count({ authorId: viewer.subjectId }) : null,
      this.prisma.$queryRaw<Array<{ count: bigint }>>`
        SELECT COUNT(DISTINCT p."authorId") AS "count"
        FROM "forum_posts" p
        JOIN "forum_topics" t ON t."id" = p."topicId"
        WHERE t."forumId" = ${forumId}
          AND t."mergedIntoTopicId" IS NULL
          AND t."state"::text IN ('OPEN', 'CLOSED')
          AND p."state"::text = 'VISIBLE'`,
    ]);
    return {
      total,
      questions,
      discussions: total - questions,
      accepted,
      unsolved,
      noReplies,
      closed,
      archived,
      mine,
      participants: Number(participants[0]?.count ?? 0),
    };
  }

  /** Throws NOT_FOUND unless the viewer may see the section. */
  async assertVisibleForum(viewerId: string, forumId: string): Promise<void> {
    const viewer = await this.authenticated(viewerId);
    await this.visibleForum(forumId, viewer);
  }

  /**
   * The signed-in viewer's own or followed topics across every forum they can
   * see right now; trashed and merged topics are excluded.
   */
  async viewerTopics(
    viewerId: string,
    collection: ForumViewerCollection,
    page: number,
    limit: number,
  ): Promise<ForumPage<ForumTopicSummary>> {
    const viewer = await this.authenticated(viewerId);
    const { skip, take, safePage } = this.paging(page, limit);
    const forumIds = await this.visibleForumIds(viewer);
    const where: Prisma.ForumTopicWhereInput = {
      forumId: { in: forumIds },
      mergedIntoTopicId: null,
      state: { in: ['OPEN', 'CLOSED', 'ARCHIVED'] },
      ...(collection === 'AUTHORED'
        ? { authorId: viewerId }
        : collection === 'SUBSCRIBED'
          ? { subscriptions: { some: { userId: viewerId } } }
          : {
              state: { in: ['OPEN', 'CLOSED'] },
              forum: { followers: { some: { userId: viewerId } } },
            }),
    };
    const [rows, total] = await Promise.all([
      this.prisma.forumTopic.findMany({
        where,
        orderBy: [
          collection === 'FOLLOWED_SECTIONS'
            ? { createdAt: 'desc' }
            : { lastPostAt: 'desc' },
          { id: 'desc' },
        ],
        skip,
        take,
      }),
      this.prisma.forumTopic.count({ where }),
    ]);
    const ids = rows.map(({ id }) => id);
    const reads = await this.readStates(viewer, ids);
    const tags = await this.topicTags(ids);
    return {
      items: rows.map((row) =>
        this.toSummary(row, reads.get(row.id) ?? 0, tags.get(row.id) ?? []),
      ),
      total,
      page: safePage,
      limit: take,
    };
  }

  private filterWhere(
    filter: ForumTopicFilter,
    viewerId: string | null,
  ): Prisma.ForumTopicWhereInput {
    if (filter === 'MINE') return { authorId: viewerId ?? '' };
    if (filter === 'NO_REPLIES') return { postCount: 1 };
    if (filter === 'UNSOLVED')
      return { kind: 'QUESTION', acceptedAnswerPostId: null };
    return {};
  }

  /** Forums whose category the viewer can see (same rules as browsing). */
  private async visibleForumIds(viewer: ForumViewerFacts): Promise<string[]> {
    const forums = await this.prisma.forum.findMany({
      select: {
        id: true,
        parentId: true,
        categoryId: true,
        active: true,
        parent: { select: { active: true } },
        category: {
          select: {
            active: true,
            visibility: true,
            audience: { select: { subjectKey: true } },
          },
        },
      },
    });
    const grants = await this.access.grants(viewer, forums);
    return forums
      .filter(
        (forum) =>
          grants.get(forum.id)?.read === true &&
          (viewer.seesAllCategories ||
            (forum.active &&
              forum.category.active &&
              (forum.parent?.active ?? true))) &&
          canSeeCategory(
            {
              visibility: forum.category.visibility,
              audienceKeys: forum.category.audience.map(
                ({ subjectKey }) => subjectKey,
              ),
            },
            viewer,
          ),
      )
      .map(({ id }) => id);
  }

  async topic(
    viewerId: string | null,
    topicId: string,
  ): Promise<ForumTopicSummary> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const { topic } = await this.visibleTopic(topicId, viewer);
    const reads = await this.readStates(viewer, [topic.id]);
    const tags = await this.topicTags([topic.id]);
    return this.toSummary(
      topic,
      viewer.subjectId ? (reads.get(topic.id) ?? 0) : null,
      tags.get(topic.id) ?? [],
    );
  }

  async posts(
    viewerId: string | null,
    topicId: string,
    page: number,
    limit: number,
    sort: ForumReplySort = 'OLDEST',
  ): Promise<ForumPage<ForumPostView>> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const { topic, categoryId, forum } = await this.visibleTopic(
      topicId,
      viewer,
    );
    const staff =
      viewer.subjectId !== null &&
      (topic.curatorId === viewer.subjectId ||
        (await this.isModerator(viewer, categoryId, forum)));
    const { skip, take, safePage } = this.paging(page, limit);
    const [rows, total] = await Promise.all([
      this.postPage(topicId, sort, safePage, skip, take),
      this.prisma.forumPost.count({ where: { topicId } }),
    ]);
    const notes = await this.staffNotes(rows.map(({ id }) => id));
    const items = await Promise.all(
      rows.map(async (row) =>
        this.redactFor(
          viewer,
          this.postView(row, staff, notes.get(row.id) ?? [], viewer.subjectId),
          // Below the section's hidden-content floor, hidden blocks stay
          // locked as for a guest (staff always see them).
          staff || atLeastRole(viewerRole(viewer), forum.gateViewRole)
            ? viewer.subjectId
            : null,
        ),
      ),
    );
    return {
      items,
      total,
      page: safePage,
      limit: take,
    };
  }

  /**
   * Where a post lives, for links that only know the post ID (activity
   * feed). Same visibility as the topic; unknown or hidden → not found.
   * The page is for the default OLDEST order with the given page size.
   */
  async postLocation(
    viewerId: string | null,
    postId: string,
    limit: number,
  ): Promise<{ topicId: string; number: number; page: number }> {
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, number: true },
    });
    if (!post) this.notFound('Post');
    const viewer = await this.viewers.read(viewerId, new Date());
    await this.visibleTopic(post.topicId, viewer);
    const { take } = this.paging(1, limit);
    const position = await this.prisma.forumPost.count({
      where: { topicId: post.topicId, number: { lte: post.number } },
    });
    return {
      topicId: post.topicId,
      number: post.number,
      page: Math.max(1, Math.ceil(position / take)),
    };
  }

  /**
   * One page of posts. Non-chronological sorts keep the first post at the
   * top of page 1 and order only the replies, so a page still holds
   * `take` posts and the total stays the topic post count.
   */
  private async postPage(
    topicId: string,
    sort: ForumReplySort,
    page: number,
    skip: number,
    take: number,
  ): Promise<ForumPost[]> {
    if (sort === 'OLDEST') {
      return this.prisma.forumPost.findMany({
        where: { topicId },
        orderBy: { number: 'asc' },
        skip,
        take,
      });
    }
    const first =
      page === 1
        ? await this.prisma.forumPost.findMany({
            where: { topicId, number: 1 },
          })
        : [];
    const replySkip = page === 1 ? 0 : skip - 1;
    const replyTake = page === 1 ? take - 1 : take;
    if (replyTake <= 0) return first;
    if (sort === 'NEWEST') {
      const replies = await this.prisma.forumPost.findMany({
        where: { topicId, number: { gt: 1 } },
        orderBy: { number: 'desc' },
        skip: replySkip,
        take: replyTake,
      });
      return [...first, ...replies];
    }
    const ids = await this.prisma.$queryRaw<{ id: string }[]>(Prisma.sql`
      SELECT "id" FROM "forum_posts"
      WHERE "topicId" = ${topicId} AND "number" > 1
      ORDER BY ("ratingUp" - "ratingDown") DESC, "number" ASC
      OFFSET ${replySkip} LIMIT ${replyTake}
    `);
    const replies = await this.prisma.forumPost.findMany({
      where: { id: { in: ids.map(({ id }) => id) } },
    });
    const byId = new Map(replies.map((row) => [row.id, row]));
    return [
      ...first,
      ...ids.flatMap(({ id }) => (byId.has(id) ? [byId.get(id)!] : [])),
    ];
  }

  async revisions(
    viewerId: string | null,
    postId: string,
  ): Promise<
    Array<{
      revision: number;
      editorId: string;
      plainText: string | null;
      createdAt: Date;
    }>
  > {
    const viewer = await this.viewers.read(viewerId, new Date());
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, state: true, authorId: true },
    });
    if (!post || post.state !== 'VISIBLE') this.notFound('Post');
    const { topic, categoryId, forum } = await this.visibleTopic(
      post.topicId,
      viewer,
    );
    // Old texts may hold gated content or text staff removed on purpose:
    // only the author and the topic staff may read them.
    const readsText =
      viewer.subjectId !== null &&
      (post.authorId === viewer.subjectId ||
        topic.curatorId === viewer.subjectId ||
        (await this.isModerator(viewer, categoryId, forum)));
    const rows = await this.prisma.forumPostRevision.findMany({
      where: { postId },
      orderBy: { revision: 'asc' },
      select: {
        revision: true,
        editorId: true,
        plainText: true,
        createdAt: true,
      },
    });
    return rows.map((row) => ({
      ...row,
      plainText: readsText ? row.plainText : null,
    }));
  }

  /** Owner policy for the `forum.topic` Interaction Target kind. */
  async permits(
    topicId: string,
    targetId: string,
    viewerId: string | null,
    capability: 'READ' | 'COMMENT' | 'REACT' | 'BOOKMARK' | 'SHARE',
  ): Promise<boolean> {
    if (capability === 'COMMENT') return false; // Forum replies are posts.
    const viewer = await this.viewers.read(viewerId, new Date());
    let visible: VisibleTopic;
    try {
      visible = await this.visibleTopic(topicId, viewer);
    } catch (error) {
      if (error instanceof ForumCommandError) return false;
      throw error;
    }
    if (visible.topic.interactionTargetId !== targetId) return false;
    if (capability === 'READ' || capability === 'SHARE') return true;
    if (viewer.subjectId === null) return false;
    return capability === 'BOOKMARK' || visible.topic.state === 'OPEN';
  }

  private async transition(
    actorId: string,
    topicId: string,
    to: 'OPEN' | 'CLOSED',
  ): Promise<ForumTopicSummary> {
    const viewer = await this.authenticated(actorId);
    const { topic, categoryId } = await this.visibleTopic(topicId, viewer);
    const actor = {
      id: actorId,
      moderator: await this.structure.canModerateCategory(actorId, categoryId),
    };
    const allowed =
      to === 'CLOSED'
        ? canCloseTopic(topic, actor)
        : canReopenTopic(topic, actor);
    if (!allowed) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        to === 'CLOSED'
          ? 'You cannot close this topic.'
          : 'Only curators and moderators can reopen a topic.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.forumTopic.updateMany({
        where: { id: topicId, state: to === 'CLOSED' ? 'OPEN' : 'CLOSED' },
        data: { state: to },
      });
      if (updated.count !== 1) {
        throw new ForumCommandError('CONFLICT', 'The topic state changed.');
      }
      await this.record(
        tx,
        actorId,
        'ForumTopic',
        topicId,
        to === 'CLOSED' ? 'topic.closed' : 'topic.reopened',
        { byModerator: actor.moderator && actorId !== topic.authorId },
      );
    });
    return this.summary(topicId);
  }

  private async visibleForum(forumId: string, viewer: ForumViewerFacts) {
    const forum = await this.prisma.forum.findUnique({
      where: { id: forumId },
      include: {
        category: { include: { audience: { select: { subjectKey: true } } } },
      },
    });
    if (
      !forum ||
      (!viewer.seesAllCategories &&
        (!forum.active || !forum.category.active)) ||
      !canSeeCategory(
        {
          visibility: forum.category.visibility,
          audienceKeys: forum.category.audience.map(
            ({ subjectKey }) => subjectKey,
          ),
        },
        viewer,
      )
    ) {
      this.notFound('Forum');
    }
    if (forum.parentId && !viewer.seesAllCategories) {
      const parent = await this.prisma.forum.findUnique({
        where: { id: forum.parentId },
        select: { active: true },
      });
      if (!parent?.active) this.notFound('Forum');
    }
    const grant = await this.access.grant(viewer, forum);
    if (!grant.view) this.notFound('Forum');
    return Object.assign(forum, { grant });
  }

  /** Hidden blocks: who may add them in this section and with which kinds. */
  private requireGateRules(
    viewer: ForumViewerFacts,
    forum: { gateCreateRole: ForumAccessRole; gateBlockTypes: string[] },
    document: unknown,
  ): void {
    if (!this.contains(document, isGated)) return;
    const staff = viewer.seesAllCategories || viewer.moderatesAllCategories;
    if (!staff && !atLeastRole(viewerRole(viewer), forum.gateCreateRole)) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Your role cannot add hidden blocks in this section.',
      );
    }
    const allowed = new Set(forum.gateBlockTypes);
    for (const kind of gateBlockKinds(document, GATE_NODE)) {
      if (!allowed.has(kind)) {
        throw new ForumCommandError(
          'INVALID_INPUT',
          'Hidden blocks in this section cannot contain this kind of content.',
        );
      }
    }
  }

  /** Newly attached files must fit the section's size and format limits. */
  private async requireAttachmentLimits(
    actorId: string,
    forum: { attachmentMaxMb: number | null; attachmentFormats: string[] },
    mediaIds: readonly string[],
    alreadyReferenced: readonly string[],
  ): Promise<void> {
    if (!this.media?.files) return;
    if (
      forum.attachmentMaxMb === null &&
      forum.attachmentFormats.length === 0
    ) {
      return;
    }
    const known = new Set(alreadyReferenced);
    const added = mediaIds.filter((id) => !known.has(id));
    if (added.length === 0) return;
    const files = await this.media.files(actorId, added);
    const maxBytes =
      forum.attachmentMaxMb === null
        ? null
        : forum.attachmentMaxMb * 1024 * 1024;
    for (const file of files) {
      if (maxBytes !== null && file.size > maxBytes) {
        throw new ForumCommandError(
          'INVALID_INPUT',
          `Files in this section may be at most ${forum.attachmentMaxMb} MB.`,
        );
      }
      if (
        forum.attachmentFormats.length > 0 &&
        !forum.attachmentFormats.includes(file.extension)
      ) {
        throw new ForumCommandError(
          'INVALID_INPUT',
          'This file format is not allowed in this section.',
        );
      }
    }
  }

  private requireAttachmentsAllowed(
    forum: { allowAttachments: boolean },
    mediaIds: readonly string[],
  ): void {
    if (mediaIds.length > 0 && !forum.allowAttachments) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'Attachments are turned off in this section.',
      );
    }
  }

  /** Resolves a topic the viewer may see; trashed topics only for moderators. */
  async visibleTopic(
    topicId: string,
    viewer: ForumViewerFacts,
  ): Promise<VisibleTopic> {
    const topic = await this.prisma.forumTopic.findUnique({
      where: { id: topicId },
    });
    if (!topic) this.notFound('Topic');
    const forum = await this.visibleForum(topic.forumId, viewer).catch(
      (error: unknown) => {
        if (error instanceof ForumCommandError) this.notFound('Topic');
        throw error;
      },
    );
    if (!forum.grant.read) this.notFound('Topic');
    const scope: SectionScope = {
      id: forum.id,
      parentId: forum.parentId,
      allowTopics: forum.allowTopics,
      allowReplies: forum.allowReplies,
      allowPolls: forum.allowPolls,
      allowAttachments: forum.allowAttachments,
      pinnedLimit: forum.pinnedLimit,
      attachmentMaxMb: forum.attachmentMaxMb,
      attachmentFormats: forum.attachmentFormats,
      gateViewRole: forum.gateViewRole,
      gateCreateRole: forum.gateCreateRole,
      gateBlockTypes: forum.gateBlockTypes,
      grant: forum.grant,
    };
    if (
      topic.state === 'TRASHED' &&
      !(await this.isModerator(viewer, forum.categoryId, scope))
    ) {
      this.notFound('Topic');
    }
    return {
      topic,
      categoryId: forum.categoryId,
      allowsGatedContent: forum.allowsGatedContent,
      viewer,
      forum: scope,
    };
  }

  /**
   * The one rule of who may edit a post now. Moderators and the topic's
   * curator do not need the section's own-post editing right.
   */
  mayEditPost(
    topic: Parameters<typeof canEditPost>[0],
    post: Parameters<typeof canEditPost>[1] & { state: string },
    actor: Parameters<typeof canEditPost>[2],
    grant: Pick<ForumAccessGrant, 'editOwn'>,
  ): boolean {
    return (
      post.state === 'VISIBLE' &&
      (actor.moderator || topic.curatorId === actor.id || grant.editOwn) &&
      canEditPost(topic, post, actor, new Date())
    );
  }

  /** Category moderator, supermoderator or structure manager. */
  async isModerator(
    viewer: ForumViewerFacts,
    categoryId: string,
    forum?: { id: string; parentId: string | null; grant?: ForumAccessGrant },
  ): Promise<boolean> {
    if (viewer.subjectId === null) return false;
    if (viewer.seesAllCategories || viewer.moderatesAllCategories) return true;
    if (forum?.grant?.moderate) return true;
    if (
      await this.structure.canModerateCategory(viewer.subjectId, categoryId)
    ) {
      return true;
    }
    if (!forum) return false;
    return this.structure.canModerateForum(
      viewer.subjectId,
      [forum.id, forum.parentId].filter((id): id is string => id !== null),
    );
  }

  private async authenticated(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) {
      throw new ForumCommandError('ACCESS_DENIED', 'Sign in to post.');
    }
    return viewer;
  }

  /**
   * Premoderation: a held post is reported instead of created. `submit`
   * only checks, so it never goes on to create anything.
   */
  private async requireNotHeld(
    mode: ForumCreationMode,
    viewer: ForumViewerFacts,
    categoryId: string,
    forum: { id: string; parentId: string | null; grant?: ForumAccessGrant },
  ): Promise<void> {
    if (mode === 'approve') return;
    if (await this.heldForReview(viewer, categoryId, forum)) {
      throw new ForumHeldForReview();
    }
    if (mode === 'submit') {
      throw new ForumCommandError(
        'CONFLICT',
        'Your posts here do not wait for approval.',
      );
    }
  }

  async heldForReview(
    viewer: ForumViewerFacts,
    categoryId: string,
    forum: { id: string; parentId: string | null; grant?: ForumAccessGrant },
  ): Promise<boolean> {
    const setting = await this.prisma.forumPremoderation.findUnique({
      where: { forumId: forum.id },
      select: { mode: true, threshold: true },
    });
    if (!setting || (await this.isModerator(viewer, categoryId, forum))) {
      return false;
    }
    const published = await this.prisma.forumPost.count({
      where: { authorId: viewer.subjectId!, state: 'VISIBLE' },
    });
    return isHeld(setting.mode, setting.threshold, published);
  }

  private async cooldownExempt(
    viewer: ForumViewerFacts,
    categoryId: string,
  ): Promise<boolean> {
    if (viewer.moderatesAllCategories || viewer.seesAllCategories) return true;
    return this.structure.canModerateCategory(viewer.subjectId!, categoryId);
  }

  private async cooldown(
    tx: TransactionClient,
    userId: string,
    now: Date,
    exempt: boolean,
  ): Promise<void> {
    if (exempt) return;
    const threshold = new Date(
      now.getTime() - FORUM_POSTING_COOLDOWN_SECONDS * 1000,
    );
    const rows = await tx.$queryRaw<Array<{ userId: string }>>`
      INSERT INTO "forum_posting_cooldowns" ("userId", "lastPostAt")
      VALUES (${userId}, ${now})
      ON CONFLICT ("userId") DO UPDATE SET "lastPostAt" = EXCLUDED."lastPostAt"
      WHERE "forum_posting_cooldowns"."lastPostAt" <= ${threshold}
      RETURNING "userId"`;
    if (rows.length !== 1) {
      throw new ForumCommandError(
        'RATE_LIMITED',
        `Please wait ${FORUM_POSTING_COOLDOWN_SECONDS} seconds between posts.`,
      );
    }
  }

  /** Media IDs of a validated document; new ones must be attachable by the actor. */
  private async attachableMedia(
    actorId: string,
    document: unknown,
    alreadyReferenced: readonly string[],
  ): Promise<string[]> {
    if (!this.media) return [];
    const ids = collectEditorMediaIds(
      document as Parameters<typeof collectEditorMediaIds>[0],
    );
    const known = new Set(alreadyReferenced);
    const added = ids.filter((id) => !known.has(id));
    if (added.length) {
      const rejected = await this.media.rejectedForActor(actorId, added);
      if (rejected.length) {
        throw new ForumCommandError(
          'INVALID_INPUT',
          'Some files are unavailable: they must be ready and yours or public.',
        );
      }
    }
    return ids;
  }

  private async syncMedia(
    tx: TransactionClient,
    postId: string,
    actorId: string,
    mediaIds: readonly string[],
    always = false,
  ): Promise<void> {
    if (!this.media || (!always && mediaIds.length === 0)) return;
    await this.media.sync(tx, postId, actorId, mediaIds);
  }

  private async syncMentions(
    tx: TransactionClient,
    postId: string,
    actorId: string,
    document: unknown,
  ): Promise<void> {
    await this.mentions?.sync(
      tx,
      postId,
      actorId,
      mentionedMemberIds(document),
    );
  }

  private content(
    documentJson: string,
    profile: 'topic' | 'reply',
    allowsGatedContent: boolean,
  ): ValidatedEditorDocument {
    const content =
      profile === 'topic'
        ? this.editor.normalizeForumTopic(documentJson)
        : this.editor.normalizeForumReply(documentJson);
    if (
      !this.media &&
      this.contains(content.document, (type) => MEDIA_NODES.has(type))
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'Media and attachments in forum posts are not available yet.',
      );
    }
    if (!allowsGatedContent && this.contains(content.document, isGated)) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'Hidden content is allowed only in forums enabled for it.',
      );
    }
    // A locked file is the viewer's copy; saving it would drop the file.
    if (
      this.contains(
        content.document,
        (type, node) =>
          type === 'attachment' &&
          typeof (node as { attrs?: { mediaId?: unknown } }).attrs?.mediaId !==
            'string',
      )
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'A hidden file can be saved only by someone who can open it.',
      );
    }
    // Hidden file names are left out of the text, but the post is not empty.
    if (
      !content.plainText.trim() &&
      !this.contains(content.document, (_type, node) => isGatedFile(node))
    ) {
      throw new ForumCommandError('INVALID_INPUT', 'A post cannot be empty.');
    }
    return content;
  }

  private contains(
    node: unknown,
    match: (type: string, node: unknown) => boolean,
  ): boolean {
    if (!node || typeof node !== 'object') return false;
    const record = node as { type?: unknown; content?: unknown };
    if (typeof record.type === 'string' && match(record.type, node))
      return true;
    // An EditorDocument wraps its root node in `content` (an object); nodes
    // keep their children in a `content` array.
    if (Array.isArray(record.content)) {
      return record.content.some((child) => this.contains(child, match));
    }
    return this.contains(record.content, match);
  }

  /**
   * Every saved hidden block must exist. Authors set any conditions, met or
   * not, and administrators pass; other editors must be able to read each
   * block, or saving would drop what they cannot see.
   */
  private async requireDocumentAccess(
    actorId: string,
    document: unknown,
    unlocked: boolean,
  ): Promise<void> {
    if (!this.contains(document, isGated)) return;
    const view = await this.gateAccess.project(
      JSON.stringify(document),
      actorId,
    );
    if (!unlocked && view.gates.some((gate) => !gate.allowed)) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Full access to every hidden block is required to save this post.',
      );
    }
  }

  /** The author and administrators read hidden content without conditions. */
  private async redactFor(
    viewer: ForumViewerFacts,
    view: ForumPostView,
    gateViewerId: string | null,
  ): Promise<ForumPostView> {
    if (
      viewer.subjectId !== null &&
      (viewer.seesAllCategories || view.authorId === viewer.subjectId)
    ) {
      return view;
    }
    return this.redact(view, gateViewerId);
  }

  /**
   * One post exactly as the viewer reads it in its topic, for actions on its
   * content (file downloads). Unknown or hidden → not found.
   */
  async readablePost(viewerId: string, postId: string): Promise<ForumPostView> {
    const row = await this.prisma.forumPost.findUnique({
      where: { id: postId },
    });
    if (!row) this.notFound('Post');
    const viewer = await this.viewers.read(viewerId, new Date());
    const { topic, categoryId, forum } = await this.visibleTopic(
      row.topicId,
      viewer,
    );
    const staff =
      topic.curatorId === viewerId ||
      (await this.isModerator(viewer, categoryId, forum));
    return this.redactFor(
      viewer,
      this.postView(row, staff, [], viewerId),
      staff || atLeastRole(viewerRole(viewer), forum.gateViewRole)
        ? viewerId
        : null,
    );
  }

  /** Server-side Content Gate redaction for the current viewer. */
  private async redact(
    view: ForumPostView,
    viewerId: string | null,
  ): Promise<ForumPostView> {
    if (
      view.documentJson === null ||
      !(
        view.documentJson.includes('"' + GATE_NODE + '"') ||
        view.documentJson.includes('"gateId"')
      )
    ) {
      return view;
    }
    const projected = await this.projector.project(view.documentJson, viewerId);
    return { ...view, documentJson: projected.documentJson };
  }

  private async insertPost(
    tx: TransactionClient,
    input: {
      id: string;
      topicId: string;
      number: number;
      authorId: string;
      content: ValidatedEditorDocument;
      replyToNumber: number | null;
      quotedNumbers: number[];
      createdAt: Date;
    },
  ): Promise<void> {
    const document = input.content.document as unknown as Prisma.InputJsonValue;
    await tx.forumPost.create({
      data: {
        id: input.id,
        topicId: input.topicId,
        number: input.number,
        authorId: input.authorId,
        document,
        plainText: input.content.plainText,
        searchText: input.content.searchText,
        replyToNumber: input.replyToNumber,
        quotedNumbers: input.quotedNumbers,
        createdAt: input.createdAt,
      },
    });
    await tx.forumPostRevision.create({
      data: {
        postId: input.id,
        revision: 1,
        document,
        plainText: input.content.plainText,
        editorId: input.authorId,
        createdAt: input.createdAt,
      },
    });
  }

  private async summary(topicId: string): Promise<ForumTopicSummary> {
    return this.toSummary(
      await this.prisma.forumTopic.findUniqueOrThrow({
        where: { id: topicId },
      }),
    );
  }

  /** Pinned first, then the hot score or the net rating, newest on ties. */
  private async rankedTopics(
    forumId: string,
    states: ForumTopicState[],
    since: Date | null,
    tagSlug: string | null,
    sort: 'HOT' | 'TOP',
    skip: number,
    take: number,
    filter: ForumTopicFilter = 'ALL',
    viewerId: string | null = null,
    kind: ForumTopicKind | null = null,
  ): Promise<ForumTopic[]> {
    const kindSql = kind
      ? Prisma.sql`AND "kind"::text = ${kind}`
      : Prisma.empty;
    const filterSql =
      filter === 'MINE'
        ? Prisma.sql`AND "authorId" = ${viewerId}`
        : filter === 'NO_REPLIES'
          ? Prisma.sql`AND "postCount" = 1`
          : filter === 'UNSOLVED'
            ? Prisma.sql`AND "kind"::text = 'QUESTION' AND "acceptedAnswerPostId" IS NULL`
            : Prisma.empty;
    const settings = await this.prisma.forumRankingSettings.findUnique({
      where: { id: 'default' },
    });
    const gravity =
      settings?.hotGravitySeconds ?? DEFAULT_FORUM_RANKING.hotGravitySeconds;
    const replyWeight =
      settings?.hotReplyWeight ?? DEFAULT_FORUM_RANKING.hotReplyWeight;
    const order =
      sort === 'HOT'
        ? Prisma.sql`SIGN("ratingUp" - "ratingDown") * LOG(GREATEST(ABS("ratingUp" - "ratingDown"), 1))
            + ${replyWeight} * LOG(GREATEST("postCount", 1))
            + EXTRACT(EPOCH FROM "createdAt") / ${gravity}`
        : Prisma.sql`("ratingUp" - "ratingDown")`;
    const ranked = await this.prisma.$queryRaw<Array<{ id: string }>>`
      SELECT "id" FROM "forum_topics"
      WHERE "forumId" = ${forumId}
        AND "mergedIntoTopicId" IS NULL
        AND "state"::text IN (${Prisma.join(states)})
        AND (${since}::timestamp IS NULL OR "createdAt" >= ${since})
        AND (${tagSlug}::text IS NULL OR EXISTS (
          SELECT 1 FROM "forum_topic_tags" tt
          JOIN "forum_tags" g ON g."id" = tt."tagId"
          WHERE tt."topicId" = "forum_topics"."id" AND g."slug" = ${tagSlug}
        ))
        ${filterSql}
        ${kindSql}
      ORDER BY "pinned" DESC, ${order} DESC, "createdAt" DESC, "id" DESC
      LIMIT ${take} OFFSET ${skip}`;
    const rows = await this.prisma.forumTopic.findMany({
      where: { id: { in: ranked.map(({ id }) => id) } },
    });
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ranked.map(({ id }) => byId.get(id)!).filter(Boolean);
  }

  private async readStates(
    viewer: ForumViewerFacts,
    topicIds: string[],
  ): Promise<Map<string, number>> {
    if (viewer.subjectId === null || topicIds.length === 0) return new Map();
    const rows = await this.prisma.forumTopicReadState.findMany({
      where: { userId: viewer.subjectId, topicId: { in: topicIds } },
      select: { topicId: true, lastReadNumber: true },
    });
    return new Map(rows.map((row) => [row.topicId, row.lastReadNumber]));
  }

  /** Public form of the forum visibility check for sibling Forum services. */
  visibleForumFor(forumId: string, viewer: ForumViewerFacts) {
    return this.visibleForum(forumId, viewer);
  }

  private async topicTags(
    topicIds: string[],
  ): Promise<Map<string, ForumTopicSummary['tags']>> {
    if (topicIds.length === 0) return new Map();
    const rows = await this.prisma.forumTopicTag.findMany({
      where: { topicId: { in: topicIds }, tag: { active: true } },
      select: {
        topicId: true,
        tag: { select: { id: true, slug: true, label: true } },
      },
      orderBy: { tag: { label: 'asc' } },
    });
    const map = new Map<string, ForumTopicSummary['tags']>();
    for (const row of rows) {
      map.set(row.topicId, [...(map.get(row.topicId) ?? []), row.tag]);
    }
    return map;
  }

  private toSummary(
    row: ForumTopic,
    lastRead?: number | null,
    tags: ForumTopicSummary['tags'] = [],
  ): ForumTopicSummary {
    return {
      id: row.id,
      forumId: row.forumId,
      interactionTargetId: row.interactionTargetId,
      authorId: row.authorId,
      kind: row.kind,
      title: row.title,
      state: row.state,
      pinned: row.pinned,
      curatorId: row.curatorId,
      postCount: row.postCount,
      lastPostNumber: row.lastPostNumber,
      lastPostAt: row.lastPostAt,
      lastPostAuthorId: row.lastPostAuthorId,
      ratingUp: row.ratingUp,
      ratingDown: row.ratingDown,
      viewCount: row.viewCount,
      viewerLastReadNumber: lastRead ?? null,
      acceptedAnswerPostId: row.acceptedAnswerPostId,
      mergedIntoTopicId: row.mergedIntoTopicId,
      trashedAt: row.state === 'TRASHED' ? row.trashedAt : null,
      trashedById: row.state === 'TRASHED' ? row.trashedById : null,
      trashReason: row.state === 'TRASHED' ? row.trashReason : null,
      trashComment: row.state === 'TRASHED' ? row.trashComment : null,
      tags,
      createdAt: row.createdAt,
    };
  }

  private postView(
    row: ForumPost,
    staff: boolean,
    staffNotes: ForumStaffNoteView[],
    viewerId: string | null = null,
  ): ForumPostView {
    const autoHidden = row.state === 'VISIBLE' && row.autoHiddenAt !== null;
    // While reports hide it, only the staff and the author read the text.
    const showContent =
      (row.state === 'VISIBLE' &&
        (!autoHidden || staff || row.authorId === viewerId)) ||
      (staff && (row.state === 'HIDDEN' || row.state === 'DELETED'));
    return {
      id: row.id,
      topicId: row.topicId,
      number: row.number,
      authorId: row.authorId,
      state: row.state,
      documentJson: showContent ? JSON.stringify(row.document) : null,
      autoHidden,
      replyToNumber: row.replyToNumber,
      quotedNumbers: row.quotedNumbers,
      revision: row.revision,
      ratingUp: row.ratingUp,
      ratingDown: row.ratingDown,
      createdAt: row.createdAt,
      editedAt: row.editedAt,
      lastEditorId: row.editedAt ? row.lastEditorId : null,
      moderation:
        staff && row.moderatedAt && row.moderatedById && row.moderationReason
          ? {
              at: row.moderatedAt,
              byId: row.moderatedById,
              reason: row.moderationReason,
            }
          : null,
      staffNotes,
    };
  }

  private async staffNotes(
    postIds: string[],
  ): Promise<Map<string, ForumStaffNoteView[]>> {
    const notes = postIds.length
      ? await this.prisma.forumPostStaffNote.findMany({
          where: { postId: { in: postIds }, removedAt: null },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        })
      : [];
    const grouped = new Map<string, ForumStaffNoteView[]>();
    for (const note of notes) {
      const list = grouped.get(note.postId) ?? [];
      list.push({
        id: note.id,
        authorId: note.authorId,
        role: note.role,
        body: note.body,
        createdAt: note.createdAt,
      });
      grouped.set(note.postId, list);
    }
    return grouped;
  }

  /** Stores the author network metadata of a new post (P1 B11). */
  private async captureNetwork(
    tx: TransactionClient,
    postId: string,
    client: ForumClientInfo | undefined,
  ): Promise<void> {
    const data = normalizeClientInfo(client);
    if (data.ipAddress === null && data.userAgent === null) return;
    await tx.forumPostNetwork.create({ data: { postId, ...data } });
  }

  private paging(page: number, limit: number) {
    const safePage = Math.max(1, Math.trunc(page) || 1);
    const take = Math.min(MAX_PAGE, Math.max(1, Math.trunc(limit) || 20));
    return { skip: (safePage - 1) * take, take, safePage };
  }

  /** The chosen tags, all of them from the forum's active curated list. */
  private async offeredTags(
    forumId: string,
    chosen: readonly string[],
  ): Promise<string[]> {
    const ids = normalizeTopicTagIds([...chosen]);
    if (!ids.length) return ids;
    const offered = await this.prisma.forumTag.count({
      where: { id: { in: ids }, forumId, active: true },
    });
    if (offered !== ids.length) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        "Tags must come from the forum's active curated list.",
      );
    }
    return ids;
  }

  private async record(
    tx: TransactionClient,
    actorId: string,
    targetType: 'ForumTopic' | 'ForumPost',
    targetId: string,
    action: string,
    metadata: Record<string, string | number | boolean | null | string[]>,
  ): Promise<void> {
    await this.audit.append(tx, {
      action: 'forum.' + action.replaceAll('.', '_'),
      actorType: 'USER',
      actorId,
      targetType,
      targetId,
      metadata,
    });
    await this.outbox.append(
      tx,
      createEventEnvelope({
        name: 'forum.' + action + '.v1',
        version: 1,
        category: 'integration',
        producer: PRODUCER,
        actorId,
        aggregate: { type: targetType, id: targetId },
        payload: { targetId, ...metadata },
      }),
    );
  }

  private async recordSubscriptionNotifications(
    tx: TransactionClient,
    postId: string,
    topicId: string,
    authorId: string,
  ): Promise<void> {
    let after = '';
    for (;;) {
      const subscribers = await tx.forumTopicSubscription.findMany({
        where: { topicId, userId: { gt: after, not: authorId } },
        select: { userId: true },
        orderBy: { userId: 'asc' },
        take: 500,
      });
      if (!subscribers.length) return;
      await this.outbox.append(
        tx,
        createEventEnvelope({
          name: 'notifications.forum.post.v1',
          version: 1,
          category: 'integration',
          producer: PRODUCER,
          actorId: authorId,
          aggregate: { type: 'ForumPost', id: postId },
          payload: {
            postId,
            topicId,
            authorId,
            recipientIds: subscribers.map(({ userId }) => userId),
          },
        }),
      );
      if (subscribers.length < 500) return;
      after = subscribers[subscribers.length - 1].userId;
    }
  }

  private notFound(target: string): never {
    throw new ForumCommandError('NOT_FOUND', target + ' was not found.');
  }
}

/** 💬 A forum is a promise that every reply will find its place in line. */
