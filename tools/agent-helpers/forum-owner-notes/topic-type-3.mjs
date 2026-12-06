// One-off: pass topic type settings from the topic page; query allowPolls.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/web/src/", import.meta.url);
function edit(path, fn) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const next = fn(raw.replaceAll("\r\n", "\n"));
  writeFileSync(
    url,
    raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next,
  );
}
edit("app/community/forum/topics/[topicId]/page.tsx", (text) => {
  const m = text.match(/^( *)curator=\{topic\.curator \?\? null\}\n/m);
  if (!m) throw new Error("curator prop");
  const pad = m[1];
  const block = [
    "topicType={",
    "  post.number === 1",
    "    ? {",
    "        id: topic.id,",
    "        kind: topic.kind,",
    "        canAddPoll:",
    "          !poll &&",
    '          topic.state === "OPEN" &&',
    "          (forum?.allowPolls ?? false) &&",
    "          (abilities.moderate ||",
    "            viewer?.id === topic.author?.id ||",
    "            viewer?.id === topic.curatorId),",
    "      }",
    "    : null",
    "}",
  ]
    .map((line) => pad + line + "\n")
    .join("");
  return text.replace(m[0], () => m[0] + block);
});
edit("graphql/operations/forum.graphql", (text) => {
  const next = text.replace(
    /^( +)allowAttachments\n(?= +allowTopics)/gm,
    "$&$1allowPolls\n",
  );
  if (next === text) throw new Error("query");
  return next;
});
