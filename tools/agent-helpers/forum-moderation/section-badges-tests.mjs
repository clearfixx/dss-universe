// One-off edit: e2e coverage for read-only and team-only sections.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/api/test/forum-admin-settings.e2e-spec.ts";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const anchor = "  it('keeps unlisted sections out of lists";
if (!text.includes(anchor)) throw new Error("anchor");
const block = `  it('keeps a read-only section open to its team', async () => {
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

`;
text = text.replace(anchor, () => block + anchor);
writeFileSync(path, text);
