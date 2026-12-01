// One-off: wires removal reasons into the three "to trash" entry points.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/web/src/", import.meta.url);
function edit(path, from, to) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
  const next = text.replace(from, () => to);
  writeFileSync(url, crlf ? next.replaceAll("\n", "\r\n") : next);
}

const actions = "features/forum/forum-actions.ts";
edit(
  actions,
  `export async function setForumTopicTrashed(
  topicId: string,
  trashed: boolean,
  revalidate?: string,
) {
  return trashed
    ? run(
        TrashForumTopicDocument,
        { topicId },`,
  `/** A removal sends the topic to the trash; null restores it. */
export async function setForumTopicTrashed(
  topicId: string,
  removal: ForumRemoval | null,
  revalidate?: string,
) {
  return removal
    ? run(
        TrashForumTopicDocument,
        { topicId, reason: removal.reason, comment: removal.comment },`,
);
edit(
  actions,
  `export async function moveForumTopic(`,
  `export async function purgeForumTopic(
  topicId: string,
  reason: string,
  revalidate?: string,
) {
  return run(
    PurgeForumTopicDocument,
    { topicId, reason },
    (d) => d.purgeForumTopic,
    revalidate,
  );
}

export async function saveForumTrashRetention(days: number) {
  return run(
    SetForumTrashRetentionDocument,
    { days },
    (d) => d.setForumTrashRetention,
    "/community/moderation/trash",
  );
}

export async function moveForumTopic(`,
);
edit(
  actions,
  `  PurgeForumPostDocument,\n`,
  `  PurgeForumPostDocument,
  PurgeForumTopicDocument,
  SetForumTrashRetentionDocument,
`,
);
edit(
  actions,
  `  TrashForumTopicDocument,\n`,
  `  TrashForumTopicDocument,
`,
);
edit(
  actions,
  `} from "@/gql/graphql";`,
  `} from "@/gql/graphql";

import type { ForumRemoval } from "./forum-removal";`,
);

const panel = "features/forum/forum-topic-moderation.tsx";
edit(
  panel,
  `run={() => setForumTopicTrashed(topic.id, false, path)}`,
  `run={() => setForumTopicTrashed(topic.id, null, path)}`,
);
edit(
  panel,
  `                confirmLabel="У кошик"
                destructive
                run={() => setForumTopicTrashed(topic.id, true, path)}`,
  `                confirmLabel="У кошик"
                destructive
                fields={REMOVAL_FIELDS}
                run={async (values) =>
                  removalProblem(values) ??
                  setForumTopicTrashed(topic.id, removalFrom(values), path)
                }`,
);
edit(
  panel,
  `} from "./forum-actions";`,
  `} from "./forum-actions";
import {
  REMOVAL_FIELDS,
  removalFrom,
  removalProblem,
} from "./forum-removal";`,
);

const menu = "features/forum/forum-topic-row-menu.tsx";
edit(
  menu,
  `      danger: true,
      run: () => setForumTopicTrashed(topic.id, true, path),`,
  `      danger: true,
      fields: REMOVAL_FIELDS,
      run: async (values) =>
        removalProblem(values) ??
        setForumTopicTrashed(topic.id, removalFrom(values), path),`,
);
edit(
  menu,
  `} from "./forum-actions";`,
  `} from "./forum-actions";
import {
  REMOVAL_FIELDS,
  removalFrom,
  removalProblem,
} from "./forum-removal";`,
);

const bulk = "features/forum/forum-bulk-actions.tsx";
edit(
  bulk,
  `      return setForumTopicTrashed(topic.id, true);`,
  `      return setForumTopicTrashed(topic.id, removalFrom(values));`,
);
edit(
  bulk,
  `  ): Promise<ForumResult<unknown>> => {
    const failures`,
  `  ): Promise<ForumResult<unknown>> => {
    if (action === "trash") {
      const problem = removalProblem(values);
      if (problem) return problem;
    }
    const failures`,
);
edit(
  bulk,
  `            active === "move"`,
  `            active === "trash"
              ? REMOVAL_FIELDS
              : active === "move"`,
);
edit(
  bulk,
  `} from "./forum-actions";`,
  `} from "./forum-actions";
import {
  REMOVAL_FIELDS,
  removalFrom,
  removalProblem,
} from "./forum-removal";`,
);
console.log("web edits applied");
