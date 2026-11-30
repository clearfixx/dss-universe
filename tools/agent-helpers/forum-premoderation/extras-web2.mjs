// One-off edit: queue row extras, queue errors of replies, composer tests.
import { readFileSync, writeFileSync } from "node:fs";

const base = "apps/web/src/features/forum/";
function edit(file, pairs) {
  let text = readFileSync(base + file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(file + ": " + from.slice(0, 60));
    text = text.replace(from, () => to);
  }
  writeFileSync(base + file, text);
}

edit("forum-mod-queue.tsx", [
  [
    "      {full ? (\n",
    "      <ForumSubmissionExtras tags={item.tags} poll={item.poll} />\n      {full ? (\n",
  ],
  [
    'from "./forum-premoderation-actions";\n',
    'from "./forum-premoderation-actions";\nimport { ForumSubmissionExtras } from "./forum-submission-extras";\n',
  ],
]);
edit("forum-reply-composer.tsx", [
  [
    `          held = (await submitReplyForReview(input)).ok;
        }
        if (!held) {
          setError(result.error.message);
          return;
        }`,
    `          const queued = await submitReplyForReview(input);
          held = queued.ok;
          // CONFLICT again means the post is not held at all.
          if (!queued.ok && queued.error.code !== "CONFLICT") {
            setError(queued.error.message);
            return;
          }
        }
        if (!held) {
          setError(result.error.message);
          return;
        }`,
  ],
]);
edit("forum-mod-queue.spec.tsx", [
  [
    '              excerpt: "Перша відповідь",\n',
    `              excerpt: "Перша відповідь",
              tags: ["node"],
              poll: {
                question: "Що обрати?",
                options: ["A", "B"],
                visibility: "ANONYMOUS",
                maxChoices: 1,
              },
`,
  ],
  [
    '    expect(screen.getByText("Перша відповідь")).toBeTruthy();\n',
    `    expect(screen.getByText("Перша відповідь")).toBeTruthy();
    expect(screen.getByText("#node")).toBeTruthy();
    expect(screen.getByText("Опитування: Що обрати?")).toBeTruthy();
`,
  ],
]);
