/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-gate-model.ts
 *
 * 🎯 Purpose:
 * Turns a hidden block's policy into the exact conditions a reader has to
 * meet (owner 2026-12-01).
 *
 * ⚠️ Important:
 * Mirrors Content Access: a group is mandatory; «усі / будь-яка» applies to
 * the numeric conditions. When the group is missing, or the reader is
 * read-only, the API does not say which other conditions are met, so none are
 * marked.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export type ForumGate = Readonly<{
  operator: string;
  requirements: ReadonlyArray<{
    kind: string;
    threshold?: number | null;
    groupKey?: string | null;
  }>;
  unmet: readonly string[];
  notice: string;
}>;

const NUMERIC: Readonly<Record<string, string>> = {
  ACCOUNT_AGE_DAYS: "Вік акаунта, днів",
  COMMENTS: "Коментарі на сайті (відповіді на форумі не враховуються)",
  FORUM_POSTS: "Ваші теми у відкритих розділах форуму",
  PUBLICATIONS: "Ваші відкриті новини та сторінки Research Lab",
  REPUTATION: "Репутація",
};

export type ForumGateCondition = Readonly<{
  text: string;
  /** null when the API does not tell. */
  met: boolean | null;
}>;

export function forumGateConditions(gate: ForumGate) {
  const readOnly = gate.notice.includes("read-only");
  const groupMissing = gate.unmet.includes("GROUP");
  const known = !readOnly && !groupMissing;
  const groups: ForumGateCondition[] = [];
  const numbers: ForumGateCondition[] = [];
  for (const requirement of gate.requirements) {
    if (requirement.kind === "GROUP") {
      groups.push({
        text: `Належати до групи «${requirement.groupKey ?? ""}»`,
        met: readOnly ? null : !groupMissing,
      });
    } else {
      numbers.push({
        text: `${NUMERIC[requirement.kind] ?? "Умова автора"}: щонайменше ${requirement.threshold ?? 0}`,
        met: known ? !gate.unmet.includes(requirement.kind) : null,
      });
    }
  }
  const heading =
    numbers.length < 2
      ? "Щоб отримати доступ, виконайте умову:"
      : gate.operator === "ANY"
        ? "Щоб отримати доступ, виконайте будь-яку з умов:"
        : "Щоб отримати доступ, виконайте всі умови:";
  return { heading, groups, numbers, readOnly };
}

type Node = {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: Node[];
};

const GATE_ID = /^[0-9a-f-]{36}$/i;

/** Hidden blocks and files the viewer cannot open in these documents. */
export function lockedForumGateIds(
  documents: ReadonlyArray<string | null | undefined>,
): string[] {
  const found = new Set<string>();
  const visit = (node: Node): void => {
    const id = node.attrs?.gateId;
    const locked =
      (node.type === "contentGate" && !node.content?.length) ||
      (node.type === "attachment" && typeof node.attrs?.mediaId !== "string");
    if (locked && typeof id === "string" && GATE_ID.test(id)) found.add(id);
    node.content?.forEach(visit);
  };
  for (const json of documents) {
    if (!json) continue;
    try {
      const parsed = JSON.parse(json) as { content?: Node };
      if (parsed.content) visit(parsed.content);
    } catch {
      // An unreadable document hides nothing to describe.
    }
  }
  return [...found];
}
