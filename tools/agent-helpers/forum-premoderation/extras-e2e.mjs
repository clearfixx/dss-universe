// One-off edit: PollsService.checkPoll and the e2e proof of kept tags/poll.
import { readFileSync, writeFileSync } from "node:fs";

function edit(file, pairs) {
  let text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(file + ": " + from.slice(0, 60));
    text = text.replace(from, () => to);
  }
  writeFileSync(file, text);
}

edit("apps/api/src/modules/interactions/application/services/polls.service.ts", [
  [
    "  async createPoll(",
    `  checkPoll(draft: PollDraft): PollDraft {
    const { question, options, visibility, maxChoices } =
      normalizePollDefinition({
        ...draft,
        interactionTargetId: '',
        createdById: '',
      });
    return { question, options, visibility, maxChoices };
  }

  async createPoll(`,
  ],
  ["PollCommands", "PollCommands,\n  type PollDraft"],
]);

edit("apps/api/test/forum-admin-settings.e2e-spec.ts", [
  [
    "import { ForumModerationService }",
    `import { ForumCurationService } from '@api/modules/forum/infrastructure/prisma-forum-curation';
import { ForumModerationService }`,
  ],
  [
    "  let premoderation: ForumPremoderationService;\n",
    `  let premoderation: ForumPremoderationService;
  let curation: ForumCurationService;
  const polls: { topicTarget: string; question: string }[] = [];
`,
  ],
  [
    `    premoderation = new ForumPremoderationService(
      fixture.prisma,
      audit,
      viewers,
      topics,
    );`,
    `    curation = new ForumCurationService(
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
    );`,
  ],
  [
    "  it('creates a held post only when a moderator approves it'",
    `  it('keeps the tags and the poll of a held topic', async () => {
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
      fixture.prisma.auditLog.count({
        where: { action: 'forum.submission_extras_failed', targetId: id },
      }),
    ).resolves.toBe(1);
  });

  it('creates a held post only when a moderator approves it'`,
  ],
]);
console.log("ok");
