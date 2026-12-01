// One-off: appends the trash lifecycle and journal cases to the trash spec.
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL(
  "../../../apps/api/test/forum-trash.e2e-spec.ts",
  import.meta.url,
);
let text = readFileSync(url, "utf8").replaceAll("\r\n", "\n");
const sub = (from, to) => {
  if (!text.includes(from)) throw new Error(from);
  text = text.replace(from, () => to);
};
sub(
  "import { ForumModerationService }",
  `import { ForumJournalService } from '@api/modules/forum/infrastructure/prisma-forum-journal';
import { ForumTrashService } from '@api/modules/forum/infrastructure/prisma-forum-trash';
import { ForumModerationService }`,
);
sub(
  "  let moderation: ForumModerationService;\n",
  `  let moderation: ForumModerationService;
  let trash: ForumTrashService;
  let journal: ForumJournalService;
`,
);
sub(
  `      topics,
    );
  }, 60000);`,
  `      topics,
    );
    trash = new ForumTrashService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
    );
    journal = new ForumJournalService(fixture.prisma, viewers, topics);
  }, 60000);`,
);
sub(
  `  it('denies the trash to members'`,
  `  const filter = {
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
    const reply = await topics.createReply(replier, {
      topicId: topic.id,
      documentJson: doc,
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

  it('denies the trash to members'`,
);
writeFileSync(url, text);
console.log("tests added");
