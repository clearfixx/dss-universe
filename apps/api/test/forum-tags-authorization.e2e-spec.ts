/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/test/forum-tags-authorization.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Who may change a topic's tags, checked through the GraphQL API: the same
 * rule as editing the first post, including the section's own-post right.
 *
 * ⚠️ Important:
 * Boots the application on an isolated schema of the disposable dss_test
 * database.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ValidationPipe, type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createEmptyEditorDocument } from '@dss/editor';
import { randomUUID } from 'node:crypto';
import request from 'supertest';
import type { App } from 'supertest/types';

import { ForumPremoderationService } from '@api/modules/forum/infrastructure/prisma-forum-premoderation';
import { ForumStructureService } from '@api/modules/forum/infrastructure/prisma-forum-structure';
import { ForumTopicsService } from '@api/modules/forum/infrastructure/prisma-forum-topics';
import { AppModule } from '../src/app.module';
import { Permission } from '../src/core/authorization/enums/permission.registry';
import { PrismaService } from '../src/core/database';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

type Person = { id: string; token: string };
type Reply = {
  data?: Record<string, unknown> | null;
  errors?: Array<{ message: string }>;
};

describe('Forum topic tags authorization (GraphQL e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let app: INestApplication<App>;
  let author: Person;
  let outsider: Person;
  let moderator: Person;
  let stranger: Person;
  let curator: Person;
  let forumId: string;
  let topicId: string;
  let adminId: string;
  const tags = { own: '', second: '', retired: '', foreign: '' };

  async function graphql(
    query: string,
    variables: Record<string, unknown>,
    token?: string,
  ): Promise<Reply> {
    const call = request(app.getHttpServer()).post('/api/graphql');
    if (token) void call.set('Authorization', `Bearer ${token}`);
    return (await call.send({ query, variables }).expect(200)).body as Reply;
  }

  function body(): string {
    return JSON.stringify({
      ...createEmptyEditorDocument('FORUM_TOPIC'),
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'Body' }] },
        ],
      },
    });
  }

  async function person(): Promise<Person> {
    const name = `tags-${randomUUID().slice(0, 12)}`;
    const reply = await graphql(
      `
        mutation ($input: RegisterInput!) {
          register(input: $input) {
            user {
              id
            }
            tokens {
              accessToken
            }
          }
        }
      `,
      {
        input: {
          username: name,
          email: `${name}@dss.test`,
          password: 'dss-test-password',
          displayName: name,
        },
      },
    );
    const identity = reply.data?.register as {
      user: { id: string };
      tokens: { accessToken: string };
    };
    return { id: identity.user.id, token: identity.tokens.accessToken };
  }

  async function grant(userId: string, key: string) {
    const permission = await fixture.prisma.permission.upsert({
      where: { key },
      update: {},
      create: { key, label: key },
    });
    await fixture.prisma.userPermission.create({
      data: { userId, permissionId: permission.id },
    });
  }

  const setTags = (who: Person | null, tagIds: string[]) =>
    graphql(
      `
        mutation ($topicId: ID!, $tagIds: [ID!]!) {
          setForumTopicTags(topicId: $topicId, tagIds: $tagIds) {
            id
          }
        }
      `,
      { topicId, tagIds },
      who?.token,
    );

  const state = async () => ({
    tags: (
      await fixture.prisma.forumTopicTag.findMany({
        where: { topicId },
        orderBy: { tagId: 'asc' },
      })
    ).map(({ tagId }) => tagId),
    events: await fixture.prisma.outboxEvent.count({
      where: { eventName: 'forum.tags.set.v1', aggregateId: topicId },
    }),
    audits: await fixture.prisma.auditRecord.count({
      where: { action: 'forum.tags_set', targetId: topicId },
    }),
  });

  async function allowed(who: Person, tagId: string) {
    const before = await state();
    const reply = await setTags(who, [tagId]);
    expect(reply.errors).toBeUndefined();
    await expect(state()).resolves.toEqual({
      tags: [tagId],
      events: before.events + 1,
      audits: before.audits + 1,
    });
  }

  async function refused(
    who: Person | null,
    tagIds: string[],
    message: RegExp,
  ) {
    const before = await state();
    const reply = await setTags(who, tagIds);
    expect(reply.errors?.[0]?.message).toMatch(message);
    await expect(state()).resolves.toEqual(before);
  }

  const ownEditing = (canEditOwn: boolean) =>
    fixture.prisma.forumAccessRule.updateMany({
      where: { forumId, role: { notIn: ['ADMIN', 'GUEST'] } },
      data: { canEditOwn: canEditOwn },
    });

  const assignCurator = (curatorId: string | null) =>
    fixture.prisma.forumTopic.update({
      where: { id: topicId },
      data: { curatorId },
    });

  const denied = /can no longer change the tags/;

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(fixture.prisma)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidUnknownValues: true,
      }),
    );
    await app.init();

    const admin = await person();
    adminId = admin.id;
    await grant(admin.id, Permission.ForumStructureManage);
    await grant(admin.id, Permission.ForumModeratorsAssign);
    [author, outsider, moderator, stranger, curator] = [
      await person(),
      await person(),
      await person(),
      await person(),
      await person(),
    ];

    const structure = app.get(ForumStructureService, { strict: false });
    const section = async () => {
      const category = await structure.createCategory(admin.id, {
        slug: 'c-' + randomUUID().slice(0, 8),
        title: 'Category',
        description: null,
        position: 0,
        visibility: 'PUBLIC',
        audienceKeys: [],
        active: true,
      });
      const forum = await structure.createForum(admin.id, {
        categoryId: category.id,
        parentId: null,
        slug: 'tags',
        title: 'Tags',
        description: null,
        position: 0,
        allowsGatedContent: false,
        active: true,
      });
      return { categoryId: category.id, forumId: forum.id };
    };
    const home = await section();
    const other = await section();
    forumId = home.forumId;
    await structure.assignModerator(admin.id, home.categoryId, moderator.id);
    await structure.assignModerator(admin.id, other.categoryId, stranger.id);

    const tag = async (inForum: string, slug: string, active = true) =>
      (
        await fixture.prisma.forumTag.create({
          data: { forumId: inForum, slug, label: slug, active },
        })
      ).id;
    tags.own = await tag(forumId, 'own');
    tags.second = await tag(forumId, 'second');
    tags.retired = await tag(forumId, 'retired', false);
    tags.foreign = await tag(other.forumId, 'foreign');

    await fixture.prisma.forumAccessRule.createMany({
      data: (
        ['GUEST', 'MEMBER', 'CONTRIBUTOR', 'MODERATOR', 'ADMIN'] as const
      ).map((role) => ({
        forumId,
        role,
        canView: true,
        canRead: true,
        canCreateTopics: role !== 'GUEST',
        canReply: role !== 'GUEST',
        canEditOwn: role !== 'GUEST',
        canDeleteOwn: role === 'ADMIN',
        canModerate: role === 'ADMIN',
        updatedById: admin.id,
      })),
    });

    const topics = app.get(ForumTopicsService, { strict: false });
    const created = await topics.createTopic(author.id, {
      forumId,
      kind: 'DISCUSSION',
      title: 'Tagged topic',
      documentJson: body(),
    });
    topicId = created.topic.id;
  }, 120000);

  afterAll(async () => {
    await app?.close();
    await fixture?.close();
  });

  it('lets the author with the own-post right tag an open topic', async () => {
    await allowed(author, tags.own);
  });

  it('refuses guests and other members', async () => {
    await refused(null, [tags.second], /unauthorized/i);
    await refused(outsider, [tags.second], denied);
  });

  it('refuses the author without the own-post right, also once revoked', async () => {
    await ownEditing(false);
    // The topic was just written: the poll grace period does not apply here.
    await refused(author, [tags.second], denied);
    await ownEditing(true);
    await allowed(author, tags.second);
    await ownEditing(false);
    await refused(author, [tags.own], denied);
  });

  it('lets the section moderator, not another section’s', async () => {
    await allowed(moderator, tags.own);
    await refused(stranger, [tags.second], denied);
  });

  it('follows the curator appointment as it is now', async () => {
    await assignCurator(curator.id);
    await allowed(curator, tags.second);
    await ownEditing(true);
    await refused(author, [tags.own], denied);
    await assignCurator(null);
    await refused(curator, [tags.own], denied);
  });

  it('refuses retired tags and tags of another section', async () => {
    const message = /active curated list/;
    await refused(moderator, [tags.foreign], message);
    await refused(moderator, [tags.retired], message);
  });

  const topicInput = (tagIds: string[]) => ({
    forumId,
    kind: 'DISCUSSION',
    title: 'Tagged from the start',
    documentJson: body(),
    tagIds,
  });

  const cooledDown = () =>
    fixture.prisma.forumPostingCooldown.deleteMany({
      where: { userId: author.id },
    });

  const create = (tagIds: string[]) =>
    graphql(
      `
        mutation ($input: CreateForumTopicInput!) {
          createForumTopic(input: $input) {
            topic {
              id
            }
          }
        }
      `,
      { input: topicInput(tagIds) },
      author.token,
    );

  const tagsOf = async (id: string) =>
    (await fixture.prisma.forumTopicTag.findMany({ where: { topicId: id } }))
      .map(({ tagId }) => tagId)
      .sort();

  it('tags a new topic as it is written, without the own-post right', async () => {
    await ownEditing(false);
    await cooledDown();
    const reply = await create([tags.own, tags.second]);
    expect(reply.errors).toBeUndefined();
    const created = (reply.data?.createForumTopic as { topic: { id: string } })
      .topic.id;
    await expect(tagsOf(created)).resolves.toEqual(
      [tags.own, tags.second].sort(),
    );
    await expect(
      fixture.prisma.outboxEvent.count({
        where: { eventName: 'forum.tags.set.v1', aggregateId: created },
      }),
    ).resolves.toBe(1);
  });

  it('writes no topic with retired or foreign tags', async () => {
    const count = () => fixture.prisma.forumTopic.count();
    for (const tagId of [tags.retired, tags.foreign]) {
      await cooledDown();
      const before = await count();
      const reply = await create([tagId]);
      expect(reply.errors?.[0]?.message).toMatch(/active curated list/);
      await expect(count()).resolves.toBe(before);
    }
  });

  it('keeps the tags of a held topic through approval', async () => {
    await ownEditing(false);
    const premoderation = app.get(ForumPremoderationService, { strict: false });
    await premoderation.setSetting(adminId, forumId, 'ALL', 5);
    const queued = await graphql(
      `
        mutation (
          $input: CreateForumTopicInput!
          $tagIds: [ID!]
          $poll: ForumTopicPollInput
        ) {
          submitForumTopic(input: $input, tagIds: $tagIds, poll: $poll)
        }
      `,
      // As the composer sends a held topic without a poll.
      { input: topicInput([]), tagIds: [tags.own], poll: null },
      author.token,
    );
    expect(queued.errors).toBeUndefined();
    const { postId } = await premoderation.approve(
      adminId,
      queued.data?.submitForumTopic as string,
    );
    const post = await fixture.prisma.forumPost.findUniqueOrThrow({
      where: { id: postId },
    });
    await expect(tagsOf(post.topicId)).resolves.toEqual([tags.own]);
    await expect(
      fixture.prisma.auditRecord.count({
        where: { action: 'forum.submission_extras_failed' },
      }),
    ).resolves.toBe(0);
    await premoderation.setSetting(adminId, forumId, 'OFF', 5);
  });

  it('refuses everyone while the first post is not visible', async () => {
    await fixture.prisma.forumPost.updateMany({
      where: { topicId, number: 1 },
      data: {
        state: 'HIDDEN',
        moderatedAt: new Date(),
        moderatedById: moderator.id,
        moderationReason: 'fixture',
      },
    });
    await refused(author, [tags.own], denied);
    await refused(moderator, [tags.own], denied);
  });
});
