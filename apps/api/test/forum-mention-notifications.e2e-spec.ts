/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/test/forum-mention-notifications.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Verifies mention notifications from a forum post to the member's list
 * against migrated PostgreSQL.
 *
 * ⚠️ Important:
 * Uses an isolated schema in the disposable dss_test database only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import { createEmptyEditorDocument } from '@dss/editor';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { OutboxWriterService } from '@api/core/events';
import type { EditorDocumentNormalizer } from '@api/modules/editor';
import type { ForumViewerFacts } from '@api/modules/forum';
import { PrismaForumPostLinks } from '@api/modules/forum/infrastructure/prisma-forum-post-links';
import { ForumModerationService } from '@api/modules/forum/infrastructure/prisma-forum-moderation';
import { ForumStructureService } from '@api/modules/forum/infrastructure/prisma-forum-structure';
import { PrismaForumSubjectVisibility } from '@api/modules/forum/infrastructure/prisma-forum-subject-visibility';
import { ForumTopicsService } from '@api/modules/forum/infrastructure/prisma-forum-topics';
import { PrismaMentionInbox } from '@api/modules/notifications/infrastructure/prisma-mention-inbox';
import { ForumMemberCardsAdapter } from '../src/composition/content-reads/infrastructure/forum-member-cards.adapter';
import { ForumMentionsAdapter } from '../src/composition/mention-notifications/infrastructure/forum-mentions.adapter';
import { MentionFeedService } from '../src/composition/mention-notifications/mention-feed.service';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Forum mention notifications (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let structure: ForumStructureService;
  let topics: ForumTopicsService;
  let moderation: ForumModerationService;
  let feed: MentionFeedService;
  const facts = new Map<string, Partial<ForumViewerFacts>>();
  const inactive = new Set<string>();
  const blocked = new Set<string>();

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    const viewers = {
      read: (subjectId: string | null) =>
        Promise.resolve({
          subjectId,
          audienceKeys: [],
          seesAllCategories: false,
          moderatesAllCategories: false,
          canAssignModerators: false,
          canPurgeContent: false,
          ...(subjectId ? facts.get(subjectId) : {}),
        }),
    };
    const audit = new AuditWriterService(new AuditRedactionService());
    const outbox = new OutboxWriterService();
    // The "document" of a test post is the list of members it mentions.
    const normalize = (json: string) => {
      const ids = JSON.parse(json) as string[];
      const document = {
        ...createEmptyEditorDocument('FORUM_REPLY'),
        content: {
          type: 'doc',
          content: [
            {
              type: 'paragraph',
              content: ids.map((userId) => ({
                type: 'mention',
                attrs: { userId, username: 'someone' },
              })),
            },
          ],
        },
      };
      return {
        document,
        canonicalJson: JSON.stringify(document),
        plainText: 'Text',
        searchText: 'text',
      };
    };
    const editor = {
      normalizeForumTopic: normalize,
      normalizeForumReply: normalize,
    } as unknown as EditorDocumentNormalizer;
    structure = new ForumStructureService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
    );
    const inbox = new PrismaMentionInbox(fixture.prisma);
    const mentions = new ForumMentionsAdapter(
      {
        // Like the real reader: unknown accounts have no evidence.
        find: async (id: string) =>
          (await fixture.prisma.user.count({ where: { id } }))
            ? ({ active: !inactive.has(id) } as never)
            : null,
      },
      {
        isBlocked: (first: string, second: string) =>
          Promise.resolve(blocked.has(first + second)),
      },
      inbox,
    );
    topics = new ForumTopicsService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      editor,
      structure,
      {
        project: (documentJson) => Promise.resolve({ documentJson, gates: [] }),
      },
      { project: (documentJson) => Promise.resolve({ documentJson }) },
      undefined,
      mentions,
    );
    moderation = new ForumModerationService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
    );
    feed = new MentionFeedService(
      inbox,
      new PrismaForumSubjectVisibility(fixture.prisma, viewers),
      new PrismaForumPostLinks(fixture.prisma),
      new ForumMemberCardsAdapter(fixture.prisma),
    );
  }, 60000);

  afterAll(async () => {
    await fixture?.close();
  });

  async function user(viewer: Partial<ForumViewerFacts> = {}) {
    const id = randomUUID();
    await fixture.prisma.user.create({
      data: {
        id,
        email: `mn-${id}@dss.test`,
        username: `mn-${id}`,
        passwordHash: 'fixture-hash',
      },
    });
    facts.set(id, viewer);
    return id;
  }

  async function scene(mentioned: (author: string) => Promise<string[]>) {
    const admin = await user({
      seesAllCategories: true,
      canAssignModerators: true,
    });
    const category = await structure.createCategory(admin, {
      slug: 'c-' + randomUUID().slice(0, 8),
      title: 'Category',
      description: null,
      position: 0,
      visibility: 'PUBLIC',
      audienceKeys: [],
      active: true,
    });
    const forum = await structure.createForum(admin, {
      categoryId: category.id,
      parentId: null,
      slug: 'f',
      title: 'Forum',
      description: null,
      position: 0,
      allowsGatedContent: false,
      active: true,
    });
    const moderator = await user();
    await structure.assignModerator(admin, category.id, moderator);
    const author = await user();
    const { topic, firstPostId } = await topics.createTopic(author, {
      forumId: forum.id,
      kind: 'DISCUSSION',
      title: 'Hello there',
      documentJson: JSON.stringify(await mentioned(author)),
    });
    return { author, moderator, topic, firstPostId };
  }

  it('notifies a mentioned member once and marks the entry read', async () => {
    const member = await user();
    const s = await scene((author) => Promise.resolve([member, author]));

    const page = await feed.page(member, 1);
    expect(page).toMatchObject({ total: 1, unread: 1, page: 1 });
    expect(page.items[0]).toMatchObject({
      postId: s.firstPostId,
      topicId: s.topic.id,
      topicTitle: 'Hello there',
      postNumber: 1,
      readAt: null,
      actor: { id: s.author },
    });
    // Mentioning yourself notifies nobody.
    await expect(feed.unreadCount(s.author)).resolves.toBe(0);

    // Someone else cannot mark the entry read.
    await feed.markRead(s.author, page.items[0].id);
    await expect(feed.unreadCount(member)).resolves.toBe(1);
    await expect(feed.markRead(member, page.items[0].id)).resolves.toBe(0);
  });

  it('follows edits: new mentions notify, removed ones disappear, returning ones stay read', async () => {
    const first = await user();
    const second = await user();
    const s = await scene(() => Promise.resolve([first]));
    await feed.markAllRead(first);

    const edit = (revision: number, ids: string[]) =>
      topics.editPost(s.author, {
        postId: s.firstPostId,
        expectedRevision: revision,
        documentJson: JSON.stringify(ids),
      });
    await edit(1, [second]);
    await expect(feed.page(first, 1)).resolves.toMatchObject({ total: 0 });
    await expect(feed.unreadCount(second)).resolves.toBe(1);

    await edit(2, [first, second]);
    await expect(feed.page(first, 1)).resolves.toMatchObject({
      total: 1,
      unread: 0,
    });
    await expect(feed.page(second, 1)).resolves.toMatchObject({ total: 1 });
  });

  it('skips inactive and blocked members and those who turned mentions off', async () => {
    const gone = await user();
    inactive.add(gone);
    const muted = await user();
    await fixture.prisma.userNotificationPreferences.create({
      data: { userId: muted, inAppCategories: ['REPUTATION'] },
    });
    const blocker = await user();
    await scene((author) => {
      blocked.add(author + blocker);
      return Promise.resolve([gone, muted, blocker, randomUUID()]);
    });

    for (const id of [gone, muted, blocker]) {
      await expect(feed.unreadCount(id)).resolves.toBe(0);
    }
  });

  it('hides the mention while the member may not see the post', async () => {
    const member = await user();
    const s = await scene(() => Promise.resolve([member]));

    await moderation.trashTopic(s.moderator, s.topic.id, 'RULES');
    await expect(feed.page(member, 1)).resolves.toMatchObject({
      total: 0,
      unread: 0,
    });
    await moderation.restoreTopic(s.moderator, s.topic.id);
    await expect(feed.unreadCount(member)).resolves.toBe(1);
  });
});
