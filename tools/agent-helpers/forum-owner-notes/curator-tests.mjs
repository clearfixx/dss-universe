// One-off: tests for the curator powers and section-level assignment.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/api/test/", import.meta.url);
function before(path, marker, block) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(marker)) throw new Error(`${path}: ${marker}`);
  const out = text.replace(marker, () => block + marker);
  writeFileSync(url, raw.includes("\r\n") ? out.replaceAll("\n", "\r\n") : out);
}
before("forum-operations.e2e-spec.ts", "  it('moves a topic with its curator", `  it('lets the moderator of one section assign its curator', async () => {
    const s = await scene();
    const topic = await thread(s.forumA.id, s.author, 0);
    const local = await user();
    await structure.assignModerator(
      s.admin,
      s.forumA.categoryId,
      local,
      s.forumA.id,
    );
    const curator = await user();
    await expect(
      operations.setCurator(local, topic.id, curator),
    ).resolves.toMatchObject({ curatorId: curator });
  });

`);
before("forum-moderation.e2e-spec.ts", "  it(", `  it('lets the curator edit, close and remove replies of the topic only', async () => {
    const s = await scene();
    const curator = await user();
    const replier = await user();
    const first = await topics.reply(replier, {
      topicId: s.topic.id,
      documentJson: 'one',
      replyToNumber: null,
      quotedNumbers: [],
    });
    const second = await topics.reply(replier, {
      topicId: s.topic.id,
      documentJson: 'two',
      replyToNumber: null,
      quotedNumbers: [],
    });
    await expect(
      moderation.hidePost(curator, first.id, 'off topic'),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await fixture.prisma.forumTopic.update({
      where: { id: s.topic.id },
      data: { curatorId: curator },
    });
    await expect(
      topics.editPost(curator, {
        postId: first.id,
        expectedRevision: 1,
        documentJson: 'tidied',
      }),
    ).resolves.toMatchObject({ revision: 2 });
    await moderation.deletePost(curator, first.id, 'off topic');
    await moderation.restorePost(curator, first.id);
    await moderation.hidePost(s.moderator, second.id, 'rules');
    await expect(
      moderation.restorePost(curator, second.id),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await topics.close(curator, s.topic.id);
    await topics.reopen(curator, s.topic.id);
  });

`);
