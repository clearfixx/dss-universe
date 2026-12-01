// One-off edit: e2e coverage for post reports. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/api/test/forum-admin-settings.e2e-spec.ts";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
function swap(from, to) {
  if (!text.includes(from)) throw new Error(`missing ${from}`);
  text = text.replace(from, () => to);
}
swap(
  `  let search: PrismaForumSearch;\n`,
  `  let search: PrismaForumSearch;\n  let reports: ForumReportsService;\n`,
);
swap(
  `    search = new PrismaForumSearch(fixture.prisma, viewers);\n`,
  `    search = new PrismaForumSearch(fixture.prisma, viewers);
    reports = new ForumReportsService(fixture.prisma, audit, viewers, topics);\n`,
);
swap(
  `import { PrismaForumSearch }`,
  `import { ForumReportsService } from '@api/modules/forum/infrastructure/prisma-forum-reports';
import { PrismaForumSearch }`,
);
swap(
  "  it('keeps unlisted sections out of lists",
  `  it('queues reports for the section’s moderators only', async () => {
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
      reports.report(author, first.id, 'SPAM', null),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      reports.report(one, first.id, 'OTHER', '  '),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await reports.report(one, first.id, 'SPAM', null);
    await expect(
      reports.report(one, first.id, 'ABUSE', null),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await reports.report(two, first.id, 'SPAM', 'links');
    await reports.report(one, second.id, 'OFFTOPIC', null);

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
      reports.report(one, first.id, 'SPAM', null),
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
    await reports.report(one, reply.id, 'ABUSE', null);
    await moderation.hidePost(keeper, reply.id, 'abuse');
    await expect(
      fixture.prisma.forumPostReport.findMany({
        where: { postId: reply.id },
        select: { status: true, resolvedById: true },
      }),
    ).resolves.toEqual([{ status: 'UPHELD', resolvedById: keeper }]);
  });

  it('keeps unlisted sections out of lists`,
);
writeFileSync(path, text);
