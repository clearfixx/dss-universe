/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-curation.ts
 *
 * 🎯 Purpose:
 * Implements CH-3a: accepted answers, curated forum tags, topic tags and
 * attaching one shared poll to a topic.
 *
 * ⚠️ Important:
 * Poll creation is delegated to the Interaction Platform through POLL_COMMANDS;
 * one poll per topic is guaranteed by its Interaction Target uniqueness.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { createEventEnvelope, OutboxWriterService } from '@api/core/events';
import {
  POLL_COMMANDS,
  type PollCommands,
  type PollDraft,
  type PollVisibility,
} from '@api/modules/interactions';
import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import {
  assertCanAcceptAnswer,
  normalizeTag,
  normalizeTopicTagIds,
} from '../domain/forum-curation.rules';
import type { ForumModerationActor } from '../domain/forum-moderation.rules';
import { canEditPost } from '../domain/forum-topic.rules';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import {
  FORUM_REPLY_EDIT_WINDOW_MS,
  FORUM_TOPIC_KINDS,
  type ForumTopicKind,
  type ForumTopicSummary,
} from '../domain/types/forum-topic.type';
import { ForumTopicsService } from './prisma-forum-topics';

const PRODUCER = 'dss.api.forum';

export type ForumTagView = {
  id: string;
  forumId: string;
  slug: string;
  label: string;
  active: boolean;
};

@Injectable()
export class ForumCurationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly outbox: OutboxWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    @Inject(POLL_COMMANDS)
    private readonly polls: PollCommands,
    private readonly topics: ForumTopicsService,
  ) {}

  async acceptAnswer(
    actorId: string,
    topicId: string,
    postId: string,
  ): Promise<ForumTopicSummary> {
    const { topic, actor } = await this.scope(actorId, topicId);
    const answer = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, number: true, authorId: true, state: true },
    });
    if (!answer) this.notFound('Post');
    assertCanAcceptAnswer(topic, answer, topicId, actor);
    await this.prisma.$transaction(async (tx) => {
      const updated = await tx.forumTopic.updateMany({
        where: {
          id: topicId,
          acceptedAnswerPostId: topic.acceptedAnswerPostId,
        },
        data: {
          acceptedAnswerPostId: postId,
          acceptedAt: new Date(),
          acceptedById: actorId,
        },
      });
      if (updated.count !== 1) {
        throw new ForumCommandError(
          'CONFLICT',
          'The accepted answer changed concurrently.',
        );
      }
      await this.record(tx, actorId, 'ForumTopic', topicId, 'answer.accepted', {
        postId,
        authorId: answer.authorId,
        previousPostId: topic.acceptedAnswerPostId,
      });
      // A post earns the answer bonus once: only its first acceptance is
      // recorded (write-once) and credited; later re-acceptance is not.
      const credited = await tx.forumPost.updateMany({
        where: { id: postId, firstAcceptedAt: null },
        data: { firstAcceptedAt: new Date(), firstAcceptedById: actorId },
      });
      if (credited.count === 1) {
        await this.record(
          tx,
          actorId,
          'ForumAnswerCredit',
          postId,
          'answer.credited',
          { postId, topicId, authorId: answer.authorId },
        );
      }
    });
    return this.topics.topic(actorId, topicId);
  }

  async clearAcceptedAnswer(
    actorId: string,
    topicId: string,
  ): Promise<ForumTopicSummary> {
    const { topic, actor } = await this.scope(actorId, topicId);
    if (!actor.moderator) this.denied('Only a moderator can clear an answer.');
    if (!topic.acceptedAnswerPostId) {
      throw new ForumCommandError('CONFLICT', 'No answer is accepted.');
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.forumTopic.update({
        where: { id: topicId },
        data: {
          acceptedAnswerPostId: null,
          acceptedAt: null,
          acceptedById: null,
        },
      });
      await this.record(tx, actorId, 'ForumTopic', topicId, 'answer.cleared', {
        previousPostId: topic.acceptedAnswerPostId,
      });
    });
    return this.topics.topic(actorId, topicId);
  }

  async createTag(
    actorId: string,
    forumId: string,
    input: { slug: string; label: string },
  ): Promise<ForumTagView> {
    await this.requireForumModerator(actorId, forumId);
    const tag = normalizeTag(input);
    const id = randomUUID();
    await this.write(async (tx) => {
      await tx.forumTag.create({ data: { id, forumId, ...tag } });
      await this.record(tx, actorId, 'ForumTag', id, 'tag.created', {
        forumId,
        slug: tag.slug,
      });
    });
    return this.tag(id);
  }

  async updateTag(
    actorId: string,
    tagId: string,
    input: { slug: string; label: string; active: boolean },
  ): Promise<ForumTagView> {
    const current = await this.prisma.forumTag.findUnique({
      where: { id: tagId },
      select: { forumId: true },
    });
    if (!current) this.notFound('Tag');
    await this.requireForumModerator(actorId, current.forumId);
    const tag = normalizeTag(input);
    await this.write(async (tx) => {
      await tx.forumTag.update({
        where: { id: tagId },
        data: { ...tag, active: input.active },
      });
      await this.record(tx, actorId, 'ForumTag', tagId, 'tag.updated', {
        slug: tag.slug,
        active: input.active,
      });
    });
    return this.tag(tagId);
  }

  async forumTags(
    viewerId: string | null,
    forumId: string,
  ): Promise<ForumTagView[]> {
    const viewer = await this.viewers.read(viewerId, new Date());
    const forum = await this.topics.visibleForumFor(forumId, viewer);
    const moderator = await this.topics.isModerator(
      viewer,
      forum.categoryId,
      forum,
    );
    return this.prisma.forumTag.findMany({
      where: { forumId, ...(moderator ? {} : { active: true }) },
      orderBy: [{ label: 'asc' }, { id: 'asc' }],
    });
  }

  async setTopicTags(
    actorId: string,
    topicId: string,
    tagIds: string[],
  ): Promise<ForumTopicSummary> {
    const { topic, actor } = await this.scope(actorId, topicId);
    const firstPost = await this.prisma.forumPost.findFirstOrThrow({
      where: { topicId, number: 1 },
      select: { number: true, authorId: true, createdAt: true },
    });
    if (!canEditPost(topic, firstPost, actor, new Date())) {
      this.denied('You can no longer change the tags of this topic.');
    }
    const ids = normalizeTopicTagIds(tagIds);
    const valid = await this.prisma.forumTag.count({
      where: { id: { in: ids }, forumId: topic.forumId, active: true },
    });
    if (valid !== ids.length) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        "Tags must come from the forum's active curated list.",
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.forumTopicTag.deleteMany({ where: { topicId } });
      if (ids.length) {
        await tx.forumTopicTag.createMany({
          data: ids.map((tagId) => ({ topicId, tagId })),
        });
      }
      await this.record(tx, actorId, 'ForumTopic', topicId, 'tags.set', {
        tagIds: ids,
      });
    });
    return this.topics.topic(actorId, topicId);
  }

  /**
   * Checks the tags and the poll of a topic that does not exist yet, so a
   * waiting post never promises what its forum cannot take.
   */
  async checkNewTopicExtras(
    forumId: string,
    extras: { tagIds: string[]; poll: PollDraft | null },
  ): Promise<{ tagIds: string[]; poll: PollDraft | null }> {
    const tagIds = normalizeTopicTagIds(extras.tagIds);
    const active = await this.activeTagIds(forumId, tagIds);
    if (active.length !== tagIds.length) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        "Tags must come from the forum's active curated list.",
      );
    }
    if (!extras.poll) return { tagIds, poll: null };
    const forum = await this.prisma.forum.findUnique({
      where: { id: forumId },
      select: { allowPolls: true },
    });
    if (!forum?.allowPolls) {
      this.denied('Polls are turned off in this section.');
    }
    return { tagIds, poll: this.polls.checkPoll(extras.poll) };
  }

  /** The subset of the given tags the forum still offers. */
  async activeTagIds(forumId: string, tagIds: string[]): Promise<string[]> {
    if (!tagIds.length) return [];
    const rows = await this.prisma.forumTag.findMany({
      where: { id: { in: tagIds }, forumId, active: true },
      select: { id: true },
    });
    return rows.map(({ id }) => id);
  }

  /** Whoever may edit the first post may change the topic type. */
  async setKind(
    actorId: string,
    topicId: string,
    kind: ForumTopicKind,
  ): Promise<ForumTopicSummary> {
    const { topic, actor, forum } = await this.scope(actorId, topicId);
    const first = await this.firstPost(topicId);
    if (!this.topics.mayEditPost(topic, first, actor, forum.grant)) {
      this.denied('You cannot change the type of this topic.');
    }
    if (!FORUM_TOPIC_KINDS.includes(kind)) {
      throw new ForumCommandError('INVALID_INPUT', 'Unknown topic type.');
    }
    if (topic.kind !== kind) {
      if (topic.acceptedAnswerPostId !== null) {
        throw new ForumCommandError(
          'CONFLICT',
          'Clear the accepted answer before changing the topic type.',
        );
      }
      await this.prisma.$transaction(async (tx) => {
        const updated = await tx.forumTopic.updateMany({
          where: { id: topicId, kind: topic.kind, acceptedAnswerPostId: null },
          data: { kind },
        });
        if (updated.count !== 1) {
          throw new ForumCommandError('CONFLICT', 'The topic changed.');
        }
        await this.record(tx, actorId, 'ForumTopic', topicId, 'topic.kind', {
          from: topic.kind,
          to: kind,
        });
      });
    }
    return this.topics.topic(actorId, topicId);
  }

  async attachPoll(
    actorId: string,
    topicId: string,
    input: {
      question: string;
      options: string[];
      visibility: PollVisibility;
      maxChoices: number;
    },
  ): Promise<{ pollId: string }> {
    const { topic, actor, forum } = await this.scope(actorId, topicId);
    if (topic.authorId !== actorId && !actor.moderator && !actor.curator) {
      this.denied(
        'Only the topic author, curator or a moderator can add a poll.',
      );
    }
    if (!forum.allowPolls) {
      this.denied('Polls are turned off in this section.');
    }
    if (topic.state !== 'OPEN') {
      throw new ForumCommandError(
        'CONFLICT',
        'Polls can be added only to open topics.',
      );
    }
    // A poll is part of the first post. Right after writing it the author may
    // add one even without the own-post editing right: a topic with a poll
    // is created in two steps.
    const first = await this.firstPost(topicId);
    const fresh =
      Date.now() - first.createdAt.getTime() <= FORUM_REPLY_EDIT_WINDOW_MS;
    if (
      !this.topics.mayEditPost(topic, first, actor, {
        editOwn: forum.grant.editOwn || fresh,
      })
    ) {
      this.denied('You can no longer add a poll to this topic.');
    }
    try {
      return await this.polls.createPoll({
        interactionTargetId: topic.interactionTargetId,
        createdById: actorId,
        ...input,
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ForumCommandError(
          'CONFLICT',
          'The topic already has a poll.',
        );
      }
      throw error;
    }
  }

  private firstPost(topicId: string) {
    return this.prisma.forumPost.findFirstOrThrow({
      where: { topicId, number: 1 },
      select: { number: true, authorId: true, createdAt: true, state: true },
    });
  }

  private async scope(actorId: string, topicId: string) {
    const viewer = await this.authenticated(actorId);
    const { topic, categoryId, forum } = await this.topics.visibleTopic(
      topicId,
      viewer,
    );
    const actor: ForumModerationActor = {
      id: actorId,
      moderator: await this.topics.isModerator(viewer, categoryId, forum),
      curator: topic.curatorId === actorId,
    };
    return { topic, actor, viewer, forum };
  }

  private async requireForumModerator(actorId: string, forumId: string) {
    const viewer = await this.authenticated(actorId);
    const forum = await this.topics.visibleForumFor(forumId, viewer);
    if (!(await this.topics.isModerator(viewer, forum.categoryId, forum))) {
      this.denied('Only moderators of this category manage its tags.');
    }
  }

  private async authenticated(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) this.denied('Sign in first.');
    return viewer;
  }

  private tag(id: string): Promise<ForumTagView> {
    return this.prisma.forumTag.findUniqueOrThrow({
      where: { id },
      select: {
        id: true,
        forumId: true,
        slug: true,
        label: true,
        active: true,
      },
    });
  }

  private async write(operation: (tx: TransactionClient) => Promise<void>) {
    try {
      await this.prisma.$transaction(operation);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ForumCommandError(
          'CONFLICT',
          'A tag with this slug already exists in the forum.',
        );
      }
      throw error;
    }
  }

  private async record(
    tx: TransactionClient,
    actorId: string,
    targetType: 'ForumTopic' | 'ForumTag' | 'ForumAnswerCredit',
    targetId: string,
    action: string,
    metadata: Record<string, string | boolean | null | string[]>,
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

  private denied(message: string): never {
    throw new ForumCommandError('ACCESS_DENIED', message);
  }

  private notFound(target: string): never {
    throw new ForumCommandError('NOT_FOUND', target + ' was not found.');
  }
}
