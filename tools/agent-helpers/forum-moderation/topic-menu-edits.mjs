// One-off edit: show the moderator topic menu in a section list.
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

edit("apps/web/src/features/forum/forum-topic-row.tsx", [
  [
    ` * ⚠️ Important:
 * Server component; the whole row is a link to the topic.`,
    ` * ⚠️ Important:
 * Server component; the whole row is a link to the topic, except the
 * optional menu on its right.`,
  ],
  [
    `import Link from "next/link";
`,
    `import Link from "next/link";
import type { ReactNode } from "react";
`,
  ],
  [
    `export function ForumTopicRow({ topic }: { topic: Topic }) {`,
    `export function ForumTopicRow({
  topic,
  menu,
}: {
  topic: Topic;
  /** Moderator actions; sits above the row link. */
  menu?: ReactNode;
}) {`,
  ],
  [
    `    <li className="relative grid`,
    `    <li
      data-menu={menu ? true : undefined}
      className="relative grid data-[menu]:pr-12`,
  ],
  [
    `      </span>
    </li>
  );
}`,
    `      </span>
      {menu ? (
        <span className="absolute top-1/2 right-2 z-10 -translate-y-1/2">
          {menu}
        </span>
      ) : null}
    </li>
  );
}`,
  ],
]);

edit("apps/web/src/app/community/forum/[forumId]/page.tsx", [
  [
    `import { ForumTopicRow } from "@/features/forum/forum-topic-row";`,
    `import { ForumTopicRow } from "@/features/forum/forum-topic-row";
import { ForumTopicRowMenu } from "@/features/forum/forum-topic-row-menu";`,
  ],
  [
    `import { sectionTotals } from "@/features/forum/forum-tree-model";`,
    `import {
  sectionPaths,
  sectionTotals,
} from "@/features/forum/forum-tree-model";`,
  ],
  [
    `  const activeTags = tags.filter((tag) => tag.active);`,
    `  // Moderators manage topics straight from the list; others get no menu.
  const moveTargets = list.items.some((item) => item.viewerAbilities.moderate)
    ? sectionPaths(await loadForumCategories()).map((item) => ({
        id: item.section.id,
        title: item.parent
          ? \`\${item.parent.title} › \${item.section.title}\`
          : item.section.title,
        category: item.category.title,
      }))
    : [];
  const topicMenu = (topic: (typeof list.items)[number]) =>
    topic.viewerAbilities.moderate && !topic.mergedIntoTopicId ? (
      <ForumTopicRowMenu
        topic={topic}
        abilities={topic.viewerAbilities}
        forums={moveTargets}
        path={href({})}
      />
    ) : null;
  const activeTags = tags.filter((tag) => tag.active);`,
  ],
  [
    `                {pinned.map((topic) => (
                  <ForumTopicRow key={topic.id} topic={topic} />
                ))}`,
    `                {pinned.map((topic) => (
                  <ForumTopicRow
                    key={topic.id}
                    topic={topic}
                    menu={topicMenu(topic)}
                  />
                ))}`,
  ],
  [
    `                {regular.map((topic) => (
                  <ForumTopicRow key={topic.id} topic={topic} />
                ))}`,
    `                {regular.map((topic) => (
                  <ForumTopicRow
                    key={topic.id}
                    topic={topic}
                    menu={topicMenu(topic)}
                  />
                ))}`,
  ],
]);
