/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bulk-model.ts
 *
 * 🎯 Purpose:
 * Bulk topic actions: which selected topics each one applies to, and running
 * it topic by topic.
 *
 * ⚠️ Important:
 * There is no bulk API on purpose: every topic goes through the ordinary
 * command, with its own permission check and audit record. A failure does
 * not undo the topics already done, so the result names what failed.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumResult } from "./forum-errors";

export type ForumBulkTopic = Readonly<{
  id: string;
  title: string;
  state: string;
  pinned: boolean;
}>;

export type ForumBulkAction =
  | "close"
  | "reopen"
  | "pin"
  | "unpin"
  | "move"
  | "archive"
  | "unarchive"
  | "trash";

const APPLIES: Record<ForumBulkAction, (topic: ForumBulkTopic) => boolean> = {
  close: (topic) => topic.state === "OPEN",
  reopen: (topic) => topic.state === "CLOSED",
  pin: (topic) => !topic.pinned,
  unpin: (topic) => topic.pinned,
  move: () => true,
  archive: (topic) => topic.state !== "ARCHIVED",
  unarchive: (topic) => topic.state === "ARCHIVED",
  trash: () => true,
};

export function bulkTargets(
  action: ForumBulkAction,
  selected: readonly ForumBulkTopic[],
): ForumBulkTopic[] {
  return selected.filter(APPLIES[action]);
}

export type ForumBulkFailure = Readonly<{
  topic: ForumBulkTopic;
  message: string;
}>;

/** One at a time: the pinned limit and moves must see each other's effect. */
export async function runBulk(
  targets: readonly ForumBulkTopic[],
  command: (topic: ForumBulkTopic) => Promise<ForumResult<unknown>>,
): Promise<ForumBulkFailure[]> {
  const failures: ForumBulkFailure[] = [];
  for (const topic of targets) {
    const result = await command(topic).catch(() => null);
    if (!result?.ok) {
      failures.push({
        topic,
        message: result?.error.message ?? "Не вдалося виконати дію.",
      });
    }
  }
  return failures;
}

export function bulkFailureText(
  failures: readonly ForumBulkFailure[],
  total: number,
): string {
  const named = failures
    .slice(0, 3)
    .map(({ topic, message }) => `«${topic.title}»: ${message}`)
    .join(" ");
  const rest = failures.length > 3 ? ` Ще ${failures.length - 3}.` : "";
  return `Виконано ${total - failures.length} з ${total}. ${named}${rest}`;
}
