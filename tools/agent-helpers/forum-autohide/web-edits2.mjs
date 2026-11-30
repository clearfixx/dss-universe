// One-off edit: load the auto-hidden list for the hub queue.
import { readFileSync, writeFileSync } from "node:fs";

function edit(file, pairs) {
  let text = readFileSync(file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(file + ": " + from.slice(0, 60));
    text = text.replace(from, () => to);
  }
  writeFileSync(file, text);
}

edit("apps/web/src/features/forum/forum-data.ts", [
  [
    "export async function loadForumReportQueue(limit = 5) {",
    "export async function loadForumReportQueue(limit = 5, autoHiddenOnly = false) {",
  ],
  [
    "      query: ForumReportQueueDocument,\n      variables: { limit },",
    "      query: ForumReportQueueDocument,\n      variables: { limit, autoHiddenOnly },",
  ],
]);
edit("apps/web/src/app/community/(hub)/page.tsx", [
  [
    "  const [reportQueue, banAppeals, submissions] = await Promise.all([\n    moderation ? loadForumReportQueue(5) : null,",
    "  const [reportQueue, autoHidden, banAppeals, submissions] = await Promise.all([\n    moderation ? loadForumReportQueue(5) : null,\n    moderation ? loadForumReportQueue(5, true) : null,",
  ],
  [
    "                queue={reportQueue}\n",
    "                queue={reportQueue}\n                autoHidden={autoHidden}\n",
  ],
]);
