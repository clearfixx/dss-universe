// One-off: authors set any conditions; authors and admins read without them.
import { readFileSync, writeFileSync } from "node:fs";
const url = new URL("../../../apps/api/test/forum-gated-content.e2e-spec.ts", import.meta.url);
const raw = readFileSync(url, "utf8");
const text = raw.replaceAll("\r\n", "\n");
const start = text.indexOf("  it('requires the author to read every hidden block they save'");
const end = text.indexOf("  it('redacts hidden blocks per viewer");
if (start < 0 || end < 0) throw new Error("markers");
const next = `  it('lets authors set conditions they do not meet themselves', async () => {
    const { forumId } = await forum(true);
    const author = await user();
    const { topic, firstPostId } = await topics.createTopic(author, {
      forumId,
      kind: 'DISCUSSION',
      title: 'Strict conditions',
      documentJson: 'GATED',
    });
    // The author and an administrator read it; another member does not.
    const own = (await topics.posts(author, topic.id, 1, 20)).items[0];
    expect(own.documentJson).toContain(SECRET);
    const boss = await user({ seesAllCategories: true });
    const seen = (await topics.posts(boss, topic.id, 1, 20)).items[0];
    expect(seen.documentJson).toContain(SECRET);
    const other = await user();
    const locked = (await topics.posts(other, topic.id, 1, 20)).items[0];
    expect(locked.documentJson).not.toContain(SECRET);
    await expect(
      topics.editPost(author, {
        postId: firstPostId,
        expectedRevision: 1,
        documentJson: 'GATED',
      }),
    ).resolves.toMatchObject({ revision: 2 });
    await expect(
      topics.editPost(boss, {
        postId: firstPostId,
        expectedRevision: 2,
        documentJson: 'GATED',
      }),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
  });

`;
let out = text.slice(0, start) + next + text.slice(end);
out = out.replace(/(\.\.\.\(subjectId \? facts\.get\(subjectId\) : \{\}\),)/, "$1");
writeFileSync(url, raw.includes("\r\n") ? out.replaceAll("\n", "\r\n") : out);
