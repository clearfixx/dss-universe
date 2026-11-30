// One-off edit: wire bulk topic actions into a section page.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}

const page = "apps/web/src/app/community/forum/[forumId]/page.tsx";
let text = readFileSync(page, "utf8").replace(/\r\n/g, "\n");
// The row's right edge turns into a checkbox while selecting.
const from = text.indexOf("  const topicMenu =");
const to = text.indexOf("  const activeTags =");
if (from < 0 || to < 0) throw new Error("menu bounds");
text =
  text.slice(0, from) +
  `  const manageable = list.items.filter(
    (topic) => topic.viewerAbilities.moderate && !topic.mergedIntoTopicId,
  );
  const topicMenu = (topic: (typeof list.items)[number]) =>
    manageable.includes(topic) ? (
      <ForumTopicSlot topicId={topic.id} title={topic.title}>
        <ForumTopicRowMenu
          topic={topic}
          abilities={topic.viewerAbilities}
          forums={moveTargets}
          path={href({})}
        />
      </ForumTopicSlot>
    ) : null;
` +
  text.slice(to);
writeFileSync(page, text);

edit(page, [
  [
    `import { ForumTopicRow } from "@/features/forum/forum-topic-row";`,
    `import {
  ForumBulkProvider,
  ForumBulkToolbar,
  ForumTopicSlot,
} from "@/features/forum/forum-bulk-actions";
import { ForumTopicRow } from "@/features/forum/forum-topic-row";`,
  ],
  [
    `          {pinned.length ? (
            <section
              aria-labelledby="pinned-topics"`,
    `          {/* A new page of results starts with nothing selected. */}
          <ForumBulkProvider
            key={href({})}
            topics={manageable.map(({ id, title, state, pinned }) => ({
              id,
              title,
              state,
              pinned,
            }))}
          >
          <ForumBulkToolbar forums={moveTargets} forumId={forumId} />

          {pinned.length ? (
            <section
              aria-labelledby="pinned-topics"`,
  ],
  [
    `            ) : null}
          </section>
        </div>

        <aside`,
    `            ) : null}
          </section>
          </ForumBulkProvider>
        </div>

        <aside`,
  ],
]);
