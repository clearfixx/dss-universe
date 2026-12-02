/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/test/forum-trash.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Migrated-schema proof of the forum trash (P1 B07): trash metadata is set
 * and cleared with the topic state, and the cross-section trash list is
 * scoped to the sections the viewer moderates.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { OutboxWriterService } from '@api/core/events';
import type { EditorDocumentNormalizer } from '@api/modules/editor';
import type { ForumViewerFacts } from '@api/modules/forum';
import { ForumJournalService } from '@api/modules/forum/infrastructure/prisma-forum-journal';
import { ForumTrashService } from '@api/modules/forum/infrastructure/prisma-forum-trash';
import { ForumModerationService } from '@api/modules/forum/infrastructure/prisma-forum-moderation';
import { ForumStructureService } from '@api/modules/forum/infrastructure/prisma-forum-structure';
import { ForumTopicsService } from '@api/modules/forum/infrastructure/prisma-forum-topics';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

const doc = JSON.stringify({
  schemaVersion: 1,
  profile: 'FORUM_TOPIC',
  content: {
    type: 'doc',
    content: [{ type: 'paragraph', content: [{ type: 'text', text: 'Body' }] }],
  },
});

describe('Forum trash (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let structure: ForumStructureService;
  let topics: ForumTopicsService;
  let moderation: ForumModerationService;
  let trash: ForumTrashService;
  let journal: ForumJournalService;
  const facts = new Map<string, Partial<ForumViewerFacts>>();

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    const viewers = {
      read: (subjectId: string | null) =>
        Promise.resolve({
          subjectId,
          accessRole: subjectId ? ('MEMBER' as const) : ('GUEST' as const),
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
    const normalize = (json: string) => ({
      document: JSON.parse(json) as never,
      canonicalJson: json,
      plainText: 'Body',
      searchText: 'body',
    });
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
    topics = new ForumTopicsService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      editor,
      structure,
      {
        project: (documentJson) =>
          Promise.resolve({ documentJson, gates: [] as never }),
      },
      { project: (documentJson) => Promise.resolve({ documentJson }) },
    );
    moderation = new ForumModerationService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
    );
    trash = new ForumTrashService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
    );
    journal = new ForumJournalService(fixture.prisma, viewers, topics);
  }, 60000);

  afterAll(async () => {
    await fixture?.close();
  });

  async function user(viewer: Partial<ForumViewerFacts> = {}) {
    const id = randomUUID();
    await fixture.prisma.user.create({
      data: {
        id,
        email: `trash-${id}@dss.test`,
        username: `trash-${id.slice(0, 8)}`,
        passwordHash: 'fixture-hash',
      },
    });
    facts.set(id, viewer);
    return id;
  }

  const admin = () =>
    user({
      accessRole: 'ADMIN',
      seesAllCategories: true,
      canAssignModerators: true,
    });

  async function section(owner: string) {
    const category = await structure.createCategory(owner, {
      slug: 'c-' + randomUUID().slice(0, 8),
      title: 'Category',
      description: null,
      position: 0,
      visibility: 'PUBLIC',
      audienceKeys: [],
      active: true,
    });
    const forum = await structure.createForum(owner, {
      categoryId: category.id,
      parentId: null,
      slug: 'f-' + randomUUID().slice(0, 6),
      title: 'Forum',
      description: null,
      position: 0,
      allowsGatedContent: false,
      active: true,
    });
    return { categoryId: category.id, forumId: forum.id };
  }

  async function trashed(owner: string, forumId: string, title: string) {
    const author = await user();
    const { topic } = await topics.createTopic(author, {
      forumId,
      kind: 'DISCUSSION',
      title,
      documentJson: doc,
    });
    await moderation.trashTopic(owner, topic.id, 'RULES');
    return topic.id;
  }

  it('records who trashed a topic and clears it on restore', async () => {
    const owner = await admin();
    const { forumId } = await section(owner);
    const id = await trashed(owner, forumId, 'Spam topic');

    const inTrash = await fixture.prisma.forumTopic.findUniqueOrThrow({
      where: { id },
    });
    expect(inTrash.state).toBe('TRASHED');
    expect(inTrash.trashedById).toBe(owner);
    expect(inTrash.trashedAt).toBeInstanceOf(Date);

    const restored = await moderation.restoreTopic(owner, id);
    expect(restored.trashedAt).toBeNull();
    const row = await fixture.prisma.forumTopic.findUniqueOrThrow({
      where: { id },
    });
    expect(row.trashedAt).toBeNull();
    expect(row.trashedById).toBeNull();
  });

  it('lists only the sections the viewer moderates', async () => {
    const owner = await admin();
    const mine = await section(owner);
    const other = await section(owner);
    const a = await trashed(owner, mine.forumId, 'Mine duplicate');
    const b = await trashed(owner, other.forumId, 'Other duplicate');

    const sectionModerator = await user();
    await structure.assignModerator(
      owner,
      mine.categoryId,
      sectionModerator,
      mine.forumId,
    );
    const page = await topics.trash(sectionModerator, 1, 50);
    const ids = page.items.map((item) => item.id);
    expect(ids).toContain(a);
    expect(ids).not.toContain(b);
    expect(page.items.find((item) => item.id === a)?.trashedById).toBe(owner);

    await expect(
      topics.trash(sectionModerator, 1, 20, other.forumId),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    const supermoderator = await user({ moderatesAllCategories: true });
    const all = (await topics.trash(supermoderator, 1, 50)).items.map(
      (item) => item.id,
    );
    expect(all).toEqual(expect.arrayContaining([a, b]));

    const searched = await topics.trash(supermoderator, 1, 50, null, 'MINE');
    expect(searched.items.map((item) => item.id)).toContain(a);
    expect(searched.items.map((item) => item.id)).not.toContain(b);
  });

  const filter = {
    kind: 'ALL' as const,
    action: null,
    moderatorId: null,
    forumId: null,
    days: null,
    search: null,
  };

  const purger = () =>
    user({
      accessRole: 'ADMIN',
      seesAllCategories: true,
      canAssignModerators: true,
      canPurgeContent: true,
    });

  async function topicIn(forumId: string, title: string) {
    const author = await user();
    const { topic } = await topics.createTopic(author, {
      forumId,
      kind: 'DISCUSSION',
      title,
      documentJson: doc,
    });
    return topic;
  }

  it('requires a reason, explained when it is «other»', async () => {
    const owner = await admin();
    const { forumId } = await section(owner);
    const topic = await topicIn(forumId, 'Reasoned');
    expect(() => moderation.trashTopic(owner, topic.id, 'OTHER')).toThrow();
    const inTrash = await moderation.trashTopic(
      owner,
      topic.id,
      'OTHER',
      '  Off topic  ',
    );
    expect(inTrash).toMatchObject({
      trashReason: 'OTHER',
      trashComment: 'Off topic',
    });
    const restored = await moderation.restoreTopic(owner, topic.id);
    expect(restored).toMatchObject({ trashReason: null, trashComment: null });
  });

  it('lets only the owner erase a trashed topic, for good', async () => {
    const moderator = await admin();
    const owner = await purger();
    const { forumId } = await section(moderator);
    const id = await trashed(moderator, forumId, 'Secret title');

    await expect(
      trash.purgeTopic(moderator, id, 'Leaked data'),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await trash.purgeTopic(owner, id, 'Leaked data');

    const row = await fixture.prisma.forumTopic.findUniqueOrThrow({
      where: { id },
      include: { posts: { include: { revisions: true } } },
    });
    expect(row.title).not.toContain('Secret');
    expect(row.purgedById).toBe(owner);
    for (const post of row.posts) {
      expect(post).toMatchObject({ state: 'PURGED', plainText: '' });
      expect(post.revisions.every((r) => r.plainText === '')).toBe(true);
    }
    await expect(moderation.restoreTopic(moderator, id)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    await expect(trash.purgeTopic(owner, id, 'Again')).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    const list = await topics.trash(moderator, 1, 50, forumId);
    expect(list.items.map((item) => item.id)).not.toContain(id);
    const log = await trash.purged(moderator, 1, 50);
    // Its posts are covered by the one topic entry.
    expect(log.items.filter((entry) => entry.topicId === id)).toEqual([
      expect.objectContaining({
        kind: 'TOPIC',
        purgedById: owner,
        reason: 'Leaked data',
      }),
    ]);
  });

  it('erases by retention only after the period counted from enabling', async () => {
    const owner = await purger();
    const other = await admin();
    const { forumId } = await section(owner);
    const old = await trashed(owner, forumId, 'Old trash');
    await fixture.prisma.forumTopic.update({
      where: { id: old },
      data: { trashedAt: new Date(Date.now() - 40 * 86_400_000) },
    });
    expect(await trash.purgeExpired()).toBe(0);
    await expect(trash.setRetention(other, 30)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await trash.setRetention(owner, 30);
    // Just switched on: nothing is erased yet, however old.
    expect(await trash.purgeExpired()).toBe(0);
    const later = new Date(Date.now() + 31 * 86_400_000);
    // Losing ownership stops the automatic erasure.
    facts.set(owner, { seesAllCategories: true });
    expect(await trash.purgeExpired(later)).toBe(0);
    facts.set(owner, { seesAllCategories: true, canPurgeContent: true });
    expect(await trash.purgeExpired(later)).toBeGreaterThan(0);
    const row = await fixture.prisma.forumTopic.findUniqueOrThrow({
      where: { id: old },
    });
    expect(row.purgedAt).toBeInstanceOf(Date);
    await trash.setRetention(owner, 0);
    expect((await trash.retention(owner)).enabledAt).toBeNull();
  });

  it('keeps the journal and deleted replies inside the moderated scope', async () => {
    const owner = await admin();
    const mine = await section(owner);
    const other = await section(owner);
    const a = await trashed(owner, mine.forumId, 'Journal mine 100%');
    const b = await trashed(owner, other.forumId, 'Journal other');
    const topic = await topicIn(mine.forumId, 'With a reply');
    const replier = await user();
    const reply = await topics.reply(replier, {
      topicId: topic.id,
      documentJson: doc,
      replyToNumber: null,
      quotedNumbers: [],
    });
    await moderation.deletePost(owner, reply.id, 'Spam reply');

    const sectionModerator = await user();
    await structure.assignModerator(
      owner,
      mine.categoryId,
      sectionModerator,
      mine.forumId,
    );
    const deleted = await trash.posts(sectionModerator, 1, 20);
    expect(deleted.items).toEqual([
      expect.objectContaining({
        postId: reply.id,
        deletedById: owner,
        reason: 'Spam reply',
        number: 2,
      }),
    ]);

    const all = await journal.list(sectionModerator, filter, 1, 50);
    expect(all.items.map((entry) => entry.topicId)).toContain(a);
    expect(all.items.map((entry) => entry.topicId)).not.toContain(b);
    expect(
      all.items.find((entry) => entry.action === 'post_deleted'),
    ).toMatchObject({
      actorId: owner,
      postNumber: 2,
      reason: 'Spam reply',
      automatic: false,
    });
    const onlyPosts = await journal.list(
      sectionModerator,
      { ...filter, kind: 'POSTS' },
      1,
      50,
    );
    expect(onlyPosts.items.map((entry) => entry.action)).toEqual([
      'post_deleted',
    ]);
    // «%» is searched literally.
    const searched = await journal.list(
      sectionModerator,
      { ...filter, search: '100%', moderatorId: owner, days: 1 },
      1,
      50,
    );
    expect(searched.total).toBe(1);
    const summary = await journal.summary(sectionModerator);
    expect(summary.total).toBe(all.total);
    expect(summary.moderatorIds).toEqual([owner]);
    await expect(
      journal.list(
        sectionModerator,
        { ...filter, forumId: other.forumId },
        1,
        20,
      ),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(journal.summary(replier)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
  });

  it('shows moderation of members only with the sanctions permission', async () => {
    const owner = await admin();
    const mine = await section(owner);
    const sectionModerator = await user();
    await structure.assignModerator(
      owner,
      mine.categoryId,
      sectionModerator,
      mine.forumId,
    );
    const subject = await user();
    const banId = randomUUID();
    const event = (
      action: string,
      targetType: string,
      targetId: string,
      metadata: Record<string, string | number>,
    ) =>
      fixture.prisma.auditRecord.create({
        data: {
          action,
          actorType: 'USER',
          actorId: owner,
          targetType,
          targetId,
          metadata,
          reason: 'Rules',
          ipAddress: '203.0.113.7',
        },
      });
    await event('moderation.sanction_issued', 'User', subject, {
      kind: 'READ_ONLY',
      expiresAt: '2027-01-01T00:00:00.000Z',
    });
    await event('moderation.ban_issued', 'AccountBan', banId, {
      subjectId: subject,
    });
    await event('moderation.ban_appeal_rejected', 'BanAppeal', randomUUID(), {
      banId,
    });
    await event('forum.premoderation_set', 'Forum', mine.forumId, {
      mode: 'ALL',
      threshold: 1,
    });
    await event(
      'forum.report_settings_updated',
      'ForumReportSettings',
      'forum',
      { autoHideThreshold: 4 },
    );

    await expect(
      journal.list(sectionModerator, { ...filter, kind: 'USERS' }, 1, 20),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    const plain = await journal.list(sectionModerator, filter, 1, 50);
    expect(plain.items.some((entry) => entry.subjectId)).toBe(false);
    // A section moderator sees the section's settings, not the forum's.
    const system = await journal.list(
      sectionModerator,
      { ...filter, kind: 'SYSTEM' },
      1,
      50,
    );
    expect(system.items.map((entry) => entry.action)).toContain(
      'premoderation_set',
    );
    expect(system.items.map((entry) => entry.action)).not.toContain(
      'report_settings_updated',
    );

    const trusted = await user({
      moderatesAllCategories: true,
      canViewSanctions: true,
    });
    const people = await journal.list(
      trusted,
      { ...filter, kind: 'USERS' },
      1,
      50,
    );
    const about = people.items.filter((entry) => entry.subjectId === subject);
    expect(about.map((entry) => entry.action).sort()).toEqual([
      'ban_appeal_rejected',
      'ban_issued',
      'sanction_issued',
    ]);
    expect(
      about.find((entry) => entry.action === 'sanction_issued'),
    ).toMatchObject({
      sanctionKind: 'READ_ONLY',
      expiresAt: '2027-01-01T00:00:00.000Z',
      reason: 'Rules',
      forumId: null,
    });
    expect(JSON.stringify(people)).not.toContain('203.0.113.7');
    const appellant = await user();
    await fixture.prisma.auditRecord.create({
      data: {
        action: 'moderation.ban_appeal_submitted',
        actorType: 'USER',
        actorId: appellant,
        targetType: 'BanAppeal',
        targetId: randomUUID(),
        metadata: { banId },
      },
    });
    expect((await journal.summary(trusted)).moderatorIds).not.toContain(
      appellant,
    );
    const wholeSystem = await journal.list(
      trusted,
      { ...filter, kind: 'SYSTEM' },
      1,
      50,
    );
    expect(
      wholeSystem.items.find(
        (entry) => entry.action === 'report_settings_updated',
      )?.change,
    ).toBe('autoHideThreshold=4');
    // A section filter leaves out events that belong to no section.
    const filtered = await journal.list(
      trusted,
      { ...filter, forumId: mine.forumId },
      1,
      50,
    );
    expect(
      filtered.items.every((entry) => entry.forumId === mine.forumId),
    ).toBe(true);
  });

  it('denies the trash to members', async () => {
    const member = await user();
    await expect(topics.trash(member, 1, 20)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
  });

  it('summarises the moderator area within the viewer scope', async () => {
    const owner = await admin();
    const mine = await section(owner);
    const other = await section(owner);
    const a = await trashed(owner, mine.forumId, 'Overview mine');
    const b = await trashed(owner, other.forumId, 'Overview other');

    const sectionModerator = await user();
    await structure.assignModerator(
      owner,
      mine.categoryId,
      sectionModerator,
      mine.forumId,
    );
    const overview = await topics.moderationOverview(sectionModerator);
    expect(overview.allSections).toBe(false);
    expect(overview.sections.map(({ id }) => id)).toEqual([mine.forumId]);
    expect(overview.trashCount).toBe(1);
    const mineAction = overview.recentActions.find((r) => r.topicId === a);
    expect(mineAction).toMatchObject({
      action: 'topic.trashed',
      actorId: owner,
      topicTitle: 'Overview mine',
      postNumber: null,
    });
    expect(overview.recentActions.some((r) => r.topicId === b)).toBe(false);

    const supermoderator = await user({ moderatesAllCategories: true });
    const all = await topics.moderationOverview(supermoderator);
    expect(all.allSections).toBe(true);
    expect(all.recentActions.map((r) => r.topicId)).toEqual(
      expect.arrayContaining([a, b]),
    );

    const member = await user();
    await expect(topics.moderationOverview(member)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
  });
});
