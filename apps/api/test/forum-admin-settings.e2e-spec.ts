/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/test/forum-admin-settings.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Migrated-schema proof of the Command Deck section settings: role
 * matrices (inheritance, 404 for hidden sections, supermoderator override),
 * section switches, unlisted/searchable sections, forum-level moderators,
 * the pinned limit and the audited batch save.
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
import {
  DEFAULT_FORUM_ACCESS,
  FORUM_ACCESS_ROLES,
  type ForumAccessGrant,
} from '@api/modules/forum/domain/forum-access.rules';
import { ForumBookmarksService } from '@api/modules/forum/infrastructure/prisma-forum-bookmarks';
import { ForumCurationService } from '@api/modules/forum/infrastructure/prisma-forum-curation';
import { ForumModerationService } from '@api/modules/forum/infrastructure/prisma-forum-moderation';
import { ForumReportCategory } from '@api/modules/forum/domain/types/forum-report.type';
import { ForumReportsService } from '@api/modules/forum/infrastructure/prisma-forum-reports';
import { ForumSignaturesService } from '@api/modules/forum/infrastructure/prisma-forum-signatures';
import { ForumPremoderationService } from '@api/modules/forum/infrastructure/prisma-forum-premoderation';
import { PrismaForumSearch } from '@api/modules/forum/infrastructure/prisma-forum-search';
import { ForumStructureService } from '@api/modules/forum/infrastructure/prisma-forum-structure';
import { ForumTopicsService } from '@api/modules/forum/infrastructure/prisma-forum-topics';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

const none: ForumAccessGrant = {
  view: false,
  read: false,
  createTopics: false,
  reply: false,
  editOwn: false,
  deleteOwn: false,
  moderate: false,
};

describe('Forum admin settings (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let structure: ForumStructureService;
  let topics: ForumTopicsService;
  let moderation: ForumModerationService;
  let search: PrismaForumSearch;
  let reports: ForumReportsService;
  let signatures: ForumSignaturesService;
  let premoderation: ForumPremoderationService;
  let curation: ForumCurationService;
  const polls: { topicTarget: string; question: string }[] = [];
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
    const normalize = (json: string) => {
      const document = createEmptyEditorDocument('FORUM_REPLY');
      return {
        document,
        canonicalJson: JSON.stringify(document),
        plainText: 'Text ' + json,
        searchText: 'searchable ' + json,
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
    );
    moderation = new ForumModerationService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
    );
    search = new PrismaForumSearch(fixture.prisma, viewers);
    reports = new ForumReportsService(fixture.prisma, audit, viewers, topics);
    signatures = new ForumSignaturesService(fixture.prisma, audit, viewers);
    curation = new ForumCurationService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      {
        checkPoll: (draft) => ({ ...draft, question: draft.question.trim() }),
        createPoll: (command) => {
          polls.push({
            topicTarget: command.interactionTargetId,
            question: command.question,
          });
          return Promise.resolve({ pollId: randomUUID() });
        },
      },
      topics,
    );
    premoderation = new ForumPremoderationService(
      fixture.prisma,
      audit,
      viewers,
      topics,
      curation,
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
        email: `adm-${id}@dss.test`,
        username: `adm-${id.slice(0, 8)}`,
        passwordHash: 'fixture-hash',
      },
    });
    facts.set(id, viewer);
    return id;
  }

  async function section() {
    const admin = await user({
      accessRole: 'ADMIN',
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
      slug: 'web-' + randomUUID().slice(0, 6),
      title: 'Web',
      description: null,
      position: 0,
      allowsGatedContent: false,
      active: true,
    });
    return { admin, categoryId: category.id, forumId: forum.id };
  }

  const forumInput = (
    categoryId: string,
    change: Record<string, unknown> = {},
  ) => ({
    categoryId,
    parentId: null,
    slug: 'web',
    title: 'Web',
    description: null,
    position: 0,
    allowsGatedContent: false,
    active: true,
    ...change,
  });

  const matrix = (change: Partial<Record<string, Partial<ForumAccessGrant>>>) =>
    FORUM_ACCESS_ROLES.map((role) => ({
      role,
      ...DEFAULT_FORUM_ACCESS[role],
      ...(change[role] ?? {}),
    }));

  async function rested(userId: string) {
    await fixture.prisma.forumPostingCooldown.deleteMany({ where: { userId } });
  }

  async function open(author: string, forumId: string, title = 'Topic') {
    await rested(author);
    return (
      await topics.createTopic(author, {
        forumId,
        kind: 'DISCUSSION',
        title,
        documentJson: 'x',
      })
    ).topic;
  }

  it('hides a section from roles without view (404) and keeps supermoderators in', async () => {
    const { admin, categoryId, forumId } = await section();
    const author = await user();
    const topic = await open(author, forumId);
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId),
          access: matrix({ GUEST: none, MEMBER: none }),
        },
      ],
    });

    const member = await user();
    await expect(topics.topic(member, topic.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(topics.topic(null, topic.id)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    const tree = await structure.visibleTree(member);
    expect(
      tree.flatMap(({ forums }) => forums).some(({ id }) => id === forumId),
    ).toBe(false);

    const supermoderator = await user({
      accessRole: 'MODERATOR',
      moderatesAllCategories: true,
    });
    await expect(topics.topic(supermoderator, topic.id)).resolves.toMatchObject(
      { id: topic.id },
    );
    // A matrix that takes moderation away from moderators never narrows a
    // supermoderator's global powers.
    await moderation.pinTopic(supermoderator, topic.id, true);
  });

  it('inherits category → forum → subforum and reports the source', async () => {
    const { admin, categoryId, forumId } = await section();
    const sub = await structure.createForum(admin, {
      ...forumInput(categoryId, { parentId: forumId, slug: 'sub' }),
    });
    await structure.saveSettings(admin, {
      categories: [
        {
          id: categoryId,
          input: {
            slug: 'cat-' + randomUUID().slice(0, 6),
            title: 'Category',
            description: null,
            position: 0,
            visibility: 'PUBLIC',
            audienceKeys: [],
            active: true,
          },
          access: matrix({ MEMBER: { createTopics: false } }),
        },
      ],
      forums: [],
    });
    expect(
      (await structure.sectionAccess(admin, { forumId: sub.id })).source,
    ).toBe('CATEGORY');
    const member = await user();
    await rested(member);
    await expect(
      topics.createTopic(member, {
        forumId: sub.id,
        kind: 'DISCUSSION',
        title: 'Nope',
        documentJson: 'x',
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId),
          access: matrix({}),
        },
      ],
    });
    const access = await structure.sectionAccess(admin, { forumId: sub.id });
    expect(access.source).toBe('PARENT');
    expect(access.effective.MEMBER.createTopics).toBe(true);
    await expect(open(member, sub.id, 'Allowed now')).resolves.toBeDefined();

    await structure.saveSettings(admin, {
      categories: [],
      forums: [{ id: forumId, input: forumInput(categoryId), access: null }],
    });
    expect(
      (await structure.sectionAccess(admin, { forumId: sub.id })).source,
    ).toBe('CATEGORY');
  });

  it('applies the topic, reply, poll-free and pinned-limit switches', async () => {
    const { admin, categoryId, forumId } = await section();
    const member = await user();
    const topic = await open(member, forumId);
    const other = await open(admin, forumId, 'Second');
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId, {
            allowTopics: false,
            allowReplies: false,
            pinnedLimit: 1,
          }),
        },
      ],
    });
    await rested(member);
    await expect(
      topics.createTopic(member, {
        forumId,
        kind: 'DISCUSSION',
        title: 'Closed',
        documentJson: 'x',
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      topics.reply(member, {
        topicId: topic.id,
        documentJson: 'r',
        replyToNumber: null,
        quotedNumbers: [],
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    await moderation.pinTopic(admin, topic.id, true);
    await expect(
      moderation.pinTopic(admin, other.id, true),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('keeps a read-only section open to its team', async () => {
    const { admin, categoryId, forumId } = await section();
    const member = await user();
    const topic = await open(member, forumId);
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId, {
            allowTopics: false,
            allowReplies: false,
          }),
        },
      ],
    });
    await rested(keeper);
    await expect(open(keeper, forumId, 'Announcement')).resolves.toBeDefined();
    await rested(keeper);
    await expect(
      topics.reply(keeper, {
        topicId: topic.id,
        documentJson: 'r',
        replyToNumber: null,
        quotedNumbers: [],
      }),
    ).resolves.toBeDefined();
  });

  it('marks sections only the team sees', async () => {
    const { admin, categoryId, forumId } = await section();
    const flag = async () =>
      (await structure.visibleTree(admin))
        .flatMap(({ forums }) => forums)
        .find(({ id }) => id === forumId)?.teamOnly;
    await expect(flag()).resolves.toBe(false);
    const hidden = { view: false };
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId),
          access: matrix({
            GUEST: hidden,
            MEMBER: hidden,
            CONTRIBUTOR: hidden,
          }),
        },
      ],
    });
    await expect(flag()).resolves.toBe(true);
  });

  it('queues reports for the section’s moderators only', async () => {
    const { admin, categoryId, forumId } = await section();
    const sibling = await structure.createForum(admin, {
      ...forumInput(categoryId, { slug: 'reported-sibling' }),
    });
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    const author = await user();
    const mine = await open(author, forumId, 'Reported here');
    const theirs = await open(await user(), sibling.id, 'Reported there');
    const postOf = (topicId: string) =>
      fixture.prisma.forumPost.findFirstOrThrow({
        where: { topicId, number: 1 },
      });
    const first = await postOf(mine.id);
    const second = await postOf(theirs.id);
    const [one, two] = [await user(), await user()];

    await expect(
      reports.report(author, first.id, ForumReportCategory.SPAM, null),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      reports.report(one, first.id, ForumReportCategory.OTHER, '  '),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await reports.report(one, first.id, ForumReportCategory.SPAM, null);
    await expect(
      reports.report(one, first.id, ForumReportCategory.ABUSE, null),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await reports.report(two, first.id, ForumReportCategory.SPAM, 'links');
    await reports.report(one, second.id, ForumReportCategory.OFFTOPIC, null);

    await expect(reports.queue(keeper, 10)).resolves.toMatchObject({
      total: 1,
      items: [
        {
          postId: first.id,
          category: 'SPAM',
          topicTitle: 'Reported here',
        },
      ],
    });
    const everything = await reports.queue(admin, 50);
    expect(everything.items.map(({ postId }) => postId)).toEqual(
      expect.arrayContaining([first.id, second.id]),
    );
    // A member without moderation rights sees nothing and decides nothing.
    await expect(reports.queue(one, 10)).resolves.toMatchObject({ total: 0 });
    await expect(reports.dismiss(one, first.id)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await expect(reports.dismiss(keeper, second.id)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });

    await expect(reports.dismiss(keeper, first.id)).resolves.toBe(2);
    await expect(reports.queue(keeper, 10)).resolves.toMatchObject({
      total: 0,
    });
    // A dismissed report does not stop a later one.
    await expect(
      reports.report(one, first.id, ForumReportCategory.SPAM, null),
    ).resolves.toBe(true);

    const reply = await (async () => {
      const replier = await user();
      await rested(replier);
      return topics.reply(replier, {
        topicId: mine.id,
        documentJson: 'r',
        replyToNumber: null,
        quotedNumbers: [],
      });
    })();
    await reports.report(one, reply.id, ForumReportCategory.ABUSE, null);
    await moderation.hidePost(keeper, reply.id, 'abuse');
    await expect(
      fixture.prisma.forumPostReport.findMany({
        where: { postId: reply.id },
        select: { status: true, resolvedById: true },
      }),
    ).resolves.toEqual([{ status: 'UPHELD', resolvedById: keeper }]);
  });

  it('hides a banned or switched-off signature without losing it', async () => {
    const admin = await user({ seesAllCategories: true });
    const supermoderator = await user({ moderatesAllCategories: true });
    const writer = await user();
    const shown = async () =>
      (await signatures.visible([writer])).get(writer) ?? null;

    await expect(signatures.save(writer, 'a\nb\nc\nd')).rejects.toMatchObject({
      code: 'INVALID_INPUT',
    });
    await expect(
      signatures.save(writer, 'x'.repeat(201)),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await signatures.save(writer, '  Build.\u202E \n\n Share.  ');
    await expect(shown()).resolves.toBe('Build.\nShare.');

    // A plain member decides nothing; staff of higher rank is protected.
    await expect(
      signatures.banSignature(await user(), writer, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      signatures.banSignature(supermoderator, admin, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      signatures.banSignature(admin, admin, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    await signatures.banSignature(supermoderator, writer, 'spam link', null);
    await expect(shown()).resolves.toBeNull();
    await expect(signatures.save(writer, 'again')).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await expect(signatures.own(writer)).resolves.toMatchObject({
      text: 'Build.\nShare.',
      ban: { reason: 'spam link', expiresAt: null },
    });
    await expect(
      signatures.banSignature(admin, writer, 'twice', null),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(signatures.controls(admin, [writer, admin])).resolves.toEqual(
      new Map([[writer, 'BANNED']]),
    );
    await signatures.liftBan(admin, writer);
    await expect(shown()).resolves.toBe('Build.\nShare.');

    // A ban with an end date stops by itself.
    const soon = new Date(Date.now() + 60_000);
    await signatures.banSignature(admin, writer, 'short', soon);
    await expect(
      signatures.visible([writer], new Date(soon.getTime() + 1)),
    ).resolves.toEqual(new Map([[writer, 'Build.\nShare.']]));
    await signatures.liftBan(admin, writer);

    await expect(
      signatures.setEnabled(supermoderator, false),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await signatures.setEnabled(admin, false);
    await expect(shown()).resolves.toBeNull();
    await signatures.setEnabled(admin, true);
    await expect(shown()).resolves.toBe('Build.\nShare.');
  });

  it('keeps private bookmarks of posts the member may still read', async () => {
    const { admin, forumId } = await section();
    const bookmarks = new ForumBookmarksService(
      fixture.prisma,
      {
        read: (subjectId: string | null) =>
          Promise.resolve({
            subjectId,
            accessRole: 'MEMBER' as const,
            audienceKeys: [],
            seesAllCategories: false,
            moderatesAllCategories: false,
            canAssignModerators: false,
            canPurgeContent: false,
            ...(subjectId ? facts.get(subjectId) : {}),
          }),
      },
      topics,
    );
    const reader = await user();
    const topic = await open(admin, forumId, 'Worth saving');
    const { id: postId } = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: topic.id },
      select: { id: true },
    });

    await expect(bookmarks.set(reader, postId, true)).resolves.toBe(true);
    await expect(bookmarks.set(reader, postId, true)).resolves.toBe(true);
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      total: 1,
      items: [{ postId, topicTitle: 'Worth saving' }],
    });
    await expect(bookmarks.list(admin, 1, 20)).resolves.toMatchObject({
      total: 0,
    });

    // Text hidden by reports is not repeated in the list.
    await fixture.prisma.forumPost.update({
      where: { id: postId },
      data: { autoHiddenAt: new Date() },
    });
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      items: [{ excerpt: null }],
    });

    // A topic in the trash leaves the list; the mark can still be removed.
    await moderation.trashTopic(admin, topic.id, 'RULES');
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      total: 0,
    });
    await expect(bookmarks.set(reader, postId, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(bookmarks.set(reader, postId, false)).resolves.toBe(false);
    await expect(
      fixture.prisma.forumPostBookmark.count({ where: { userId: reader } }),
    ).resolves.toBe(0);
  });

  it('hides a post once enough established members report it', async () => {
    const { admin, categoryId, forumId } = await section();
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    const author = await user();
    await rested(author);
    const topic = await open(author, forumId, 'Reported opening post');
    const { id: postId } = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: topic.id, number: 1 },
      select: { id: true },
    });
    const established = async () => {
      const id = await user();
      await fixture.prisma.user.update({
        where: { id },
        data: { createdAt: new Date(Date.now() - 8 * 86_400_000) },
      });
      return id;
    };
    const flag = (id: string, post = postId) =>
      reports.report(id, post, ForumReportCategory.SPAM, null);
    const read = async (viewerId: string | null) =>
      (await topics.posts(viewerId, topic.id, 1, 20)).items[0];

    await expect(reports.setAutoHideThreshold(keeper, 2)).rejects.toMatchObject(
      { code: 'ACCESS_DENIED' },
    );
    await expect(reports.autoHideThreshold()).resolves.toBe(3);
    await reports.setAutoHideThreshold(admin, 2);

    // A fresh account reaches the queue but does not count.
    const first = await established();
    await flag(first);
    await flag(await user());
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });

    const second = await established();
    await flag(second);
    await expect(read(null)).resolves.toMatchObject({
      autoHidden: true,
      documentJson: null,
      state: 'VISIBLE',
    });
    for (const insider of [author, keeper]) {
      const seen = await read(insider);
      expect(seen.documentJson).not.toBeNull();
    }
    await expect(reports.queue(keeper, 10)).resolves.toMatchObject({
      items: [{ postId, autoHidden: true }],
    });

    await expect(reports.queue(keeper, 10, true)).resolves.toMatchObject({
      total: 1,
    });

    // A dismissal gives the text back, and the same people cannot re-hide it.
    await reports.dismiss(keeper, postId);
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });
    await flag(first);
    await flag(second);
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });
    await flag(await established());
    await flag(await established());
    await expect(read(null)).resolves.toMatchObject({ autoHidden: true });

    // A post of the team is only queued.
    const teamTopic = await open(keeper, forumId, 'Reported team post');
    const teamPost = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: teamTopic.id },
      select: { id: true },
    });
    await flag(await established(), teamPost.id);
    await flag(await established(), teamPost.id);
    await expect(
      fixture.prisma.forumPost.findUniqueOrThrow({
        where: { id: teamPost.id },
      }),
    ).resolves.toMatchObject({ autoHiddenAt: null });
    await reports.setAutoHideThreshold(admin, 0);
  });

  it('keeps the tags and the poll of a held topic', async () => {
    const { admin, forumId } = await section();
    const author = await user();
    await premoderation.setSetting(admin, forumId, 'ALL', 5);
    await fixture.prisma.forum.update({
      where: { id: forumId },
      data: { allowPolls: true },
    });
    const kept = await curation.createTag(admin, forumId, {
      slug: 'kept',
      label: 'Kept',
    });
    const retired = await curation.createTag(admin, forumId, {
      slug: 'retired',
      label: 'Retired',
    });
    await rested(author);
    const draft = {
      forumId,
      kind: 'DISCUSSION' as const,
      title: 'Held with extras',
      documentJson: 'body',
      tagIds: [kept.id, retired.id],
      poll: {
        question: ' Which one? ',
        options: ['A', 'B'],
        visibility: 'OPEN' as const,
        maxChoices: 1,
      },
    };
    await expect(
      premoderation.submit(author, { ...draft, tagIds: [randomUUID()] }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    const id = await premoderation.submit(author, draft);
    await premoderation.revise(author, id, 'better body');
    await expect(
      premoderation.mine(author, { forumId }),
    ).resolves.toMatchObject([
      { tags: ['Kept', 'Retired'], poll: { question: 'Which one?' } },
    ]);
    expect(polls).toHaveLength(0);

    // A tag retired while the topic waited is left out; the rest is added.
    await curation.updateTag(admin, retired.id, {
      slug: 'retired',
      label: 'Retired',
      active: false,
    });
    const { postId } = await premoderation.approve(admin, id);
    const { topic } = await fixture.prisma.forumPost.findUniqueOrThrow({
      where: { id: postId },
      select: {
        topic: {
          select: {
            interactionTargetId: true,
            tags: { select: { tagId: true } },
          },
        },
      },
    });
    expect(topic.tags).toEqual([{ tagId: kept.id }]);
    expect(polls).toEqual([
      { topicTarget: topic.interactionTargetId, question: 'Which one?' },
    ]);
    await expect(
      fixture.prisma.auditRecord.count({
        where: { action: 'forum.submission_extras_failed', targetId: id },
      }),
    ).resolves.toBe(1);
  });

  it('creates a held post only when a moderator approves it', async () => {
    const { admin, categoryId, forumId } = await section();
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    const author = await user();
    const topic = await open(admin, forumId, 'Premoderated');
    await expect(
      premoderation.setSetting(keeper, forumId, 'ALL', 5),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await premoderation.setSetting(admin, forumId, 'ALL', 5);
    await rested(author);

    const draft = {
      topicId: topic.id,
      documentJson: 'held reply',
      replyToNumber: null,
      quotedNumbers: [],
    };
    const replies = () =>
      fixture.prisma.forumPost.count({ where: { topicId: topic.id } });
    await expect(topics.reply(author, draft)).rejects.toMatchObject({
      message: 'Posts in this forum wait for approval.',
    });
    // The team is never held, and cannot queue a post by mistake.
    await expect(premoderation.submit(keeper, draft)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    const id = await premoderation.submit(author, draft, {
      ipAddress: '10.0.0.9',
      userAgent: 'held-agent',
    });
    await expect(replies()).resolves.toBe(1);
    await expect(premoderation.queue(author, 10)).resolves.toMatchObject({
      total: 0,
    });
    await expect(premoderation.queue(keeper, 10)).resolves.toMatchObject({
      total: 1,
      items: [{ id, title: 'Premoderated', status: 'PENDING' }],
    });
    await expect(premoderation.approve(author, id)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });

    const { postId } = await premoderation.approve(keeper, id);
    await expect(replies()).resolves.toBe(2);
    await expect(
      fixture.prisma.forumPost.findUniqueOrThrow({ where: { id: postId } }),
    ).resolves.toMatchObject({ authorId: author, state: 'VISIBLE' });
    await expect(
      fixture.prisma.forumSubmission.findUniqueOrThrow({ where: { id } }),
    ).resolves.toMatchObject({
      status: 'APPROVED',
      ipAddress: null,
      userAgent: null,
    });
    await expect(premoderation.approve(admin, id)).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    // Rejection keeps the text and the reason for the author alone.
    const second = await premoderation.submit(author, draft);
    await premoderation.revise(author, second, 'better reply');
    await expect(
      premoderation.reject(keeper, second, ' '),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await premoderation.reject(keeper, second, 'off topic');
    await expect(
      premoderation.mine(author, { topicId: topic.id }),
    ).resolves.toMatchObject([
      {
        status: 'REJECTED',
        rejectionReason: 'off topic',
        documentJson: 'better reply',
      },
    ]);
    await expect(
      premoderation.revise(author, second, 'again'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(replies()).resolves.toBe(2);
    await expect(premoderation.withdraw(keeper, second)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await premoderation.withdraw(author, second);

    // A failed publication leaves the post waiting.
    const third = await premoderation.submit(author, draft);
    await moderation.archiveTopic(admin, topic.id);
    await expect(premoderation.approve(keeper, third)).rejects.toBeDefined();
    await expect(
      fixture.prisma.forumSubmission.findUniqueOrThrow({
        where: { id: third },
      }),
    ).resolves.toMatchObject({ status: 'PENDING' });

    // Newcomers wait only until they have enough published posts.
    await premoderation.setSetting(admin, forumId, 'NEWCOMERS', 1);
    await rested(author);
    await expect(open(author, forumId, 'No longer new')).resolves.toBeDefined();
    const newcomer = await user();
    await expect(open(newcomer, forumId, 'First words')).rejects.toMatchObject({
      message: 'Posts in this forum wait for approval.',
    });
    await premoderation.setSetting(admin, forumId, 'OFF', 5);
    await expect(open(newcomer, forumId, 'Free')).resolves.toBeDefined();
  });

  it('keeps unlisted sections out of lists and unsearchable ones out of search', async () => {
    const { admin, categoryId, forumId } = await section();
    const member = await user();
    const topic = await open(member, forumId, 'Needle unlisted');
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        {
          id: forumId,
          input: forumInput(categoryId, { listed: false, searchable: false }),
        },
      ],
    });
    const tree = await structure.visibleTree(member);
    expect(
      tree.flatMap(({ forums }) => forums).some(({ id }) => id === forumId),
    ).toBe(false);
    await expect(topics.topic(member, topic.id)).resolves.toMatchObject({
      id: topic.id,
    });
    const found = await search.search({
      term: 'Needle unlisted',
      page: 1,
      pageSize: 10,
      viewerId: member,
    });
    expect(found.items).toHaveLength(0);
    const managerTree = await structure.visibleTree(admin);
    expect(
      managerTree
        .flatMap(({ forums }) => forums)
        .find(({ id }) => id === forumId),
    ).toMatchObject({ listed: false, searchable: false });
  });

  it('lets a forum-level moderator moderate that forum only and audits saves', async () => {
    const { admin, categoryId, forumId } = await section();
    const sibling = await structure.createForum(admin, {
      ...forumInput(categoryId, { slug: 'sibling' }),
    });
    const moderator = await user();
    await structure.assignModerator(admin, categoryId, moderator, forumId);
    const author = await user();
    const mine = await open(author, forumId, 'Mine');
    const theirs = await open(author, sibling.id, 'Theirs');
    await moderation.pinTopic(moderator, mine.id, true);
    await expect(
      moderation.pinTopic(moderator, theirs.id, true),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    const before = await fixture.prisma.auditRecord.count({
      where: { targetId: forumId, action: 'forum.forum_updated' },
    });
    await structure.saveSettings(admin, {
      categories: [],
      forums: [
        { id: forumId, input: forumInput(categoryId), access: matrix({}) },
      ],
    });
    expect(
      await fixture.prisma.auditRecord.count({
        where: { targetId: forumId, action: 'forum.forum_updated' },
      }),
    ).toBe(before + 1);
    const member = await user();
    await expect(
      structure.saveSettings(member, { categories: [], forums: [] }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
  });

  it('seeds the contributor role next to the topic points rule', async () => {
    await expect(
      fixture.prisma.role.findUnique({ where: { name: 'contributor' } }),
    ).resolves.toMatchObject({ isSystem: true });
    await expect(
      fixture.prisma.communityPointRule.findUnique({
        where: { key: 'forum.topic.created' },
      }),
    ).resolves.toMatchObject({ eventName: 'forum.topic.created.v1' });
  });
});
