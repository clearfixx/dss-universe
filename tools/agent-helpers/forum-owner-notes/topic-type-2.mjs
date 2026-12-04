// One-off: imports and the e2e test of the topic type change.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/api/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(
    url,
    raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text,
  );
}
const F = "src/modules/forum/";
change(F + "presentation/forum-topics.resolver.ts", [
  [
    "const TopicKindEnum = enumOf(FORUM_TOPIC_KINDS);",
    "export const TopicKindEnum = enumOf(FORUM_TOPIC_KINDS);",
  ],
]);
change(F + "presentation/forum-curation.resolver.ts", [
  [
    "import { ForumTopicModel } from './forum-topics.resolver';",
    "import { ForumTopicModel, TopicKindEnum } from './forum-topics.resolver';\nimport type { ForumTopicKind } from '../domain/types/forum-topic.type';",
  ],
  [
    "@Args('kind', { type: () => ForumTopicKindEnum })",
    "@Args('kind', { type: () => TopicKindEnum })",
  ],
]);
change(F + "infrastructure/prisma-forum-curation.ts", [
  [
    "import type { ForumTopicSummary } from '../domain/types/forum-topic.type';",
    "import {\n  FORUM_TOPIC_KINDS,\n  type ForumTopicKind,\n  type ForumTopicSummary,\n} from '../domain/types/forum-topic.type';",
  ],
]);
// Replace the placeholder with a real test next to the other curation tests.
const ops = new URL("test/forum-operations.e2e-spec.ts", root);
const text = readFileSync(ops, "utf8");
writeFileSync(
  ops,
  text.replace(
    /  it\('changes the topic type for whoever edits its first post'[\s\S]*?(?=  it\('names the duties)/,
    "",
  ),
);
change("test/forum-curation.e2e-spec.ts", [
  [
    "  it('rejects answers in discussions and self-accepted replies'",
    "  it('changes the topic type for whoever edits its first post', async () => {\n    const s = await scene('DISCUSSION');\n    await expect(\n      curation.setKind(s.helper, s.topic.id, 'QUESTION'),\n    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });\n    await expect(\n      curation.setKind(s.author, s.topic.id, 'QUESTION'),\n    ).resolves.toMatchObject({ kind: 'QUESTION' });\n    await curation.acceptAnswer(s.author, s.topic.id, s.reply.id);\n    await expect(\n      curation.setKind(s.moderator, s.topic.id, 'DISCUSSION'),\n    ).rejects.toMatchObject({ code: 'CONFLICT' });\n    await curation.clearAcceptedAnswer(s.moderator, s.topic.id);\n    await fixture.prisma.forumTopic.update({\n      where: { id: s.topic.id },\n      data: { curatorId: s.helper },\n    });\n    await expect(\n      curation.setKind(s.helper, s.topic.id, 'DISCUSSION'),\n    ).resolves.toMatchObject({ kind: 'DISCUSSION' });\n  });\n\n  it('rejects answers in discussions and self-accepted replies'",
  ],
]);
