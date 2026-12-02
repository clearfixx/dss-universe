// One-off: shows the «Користувачі» and «Система» journal tabs.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/web/src/", import.meta.url);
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

change("graphql/operations/forum-trash.graphql", [
  [
    `      fromForumId
      toForumId
      occurredAt
      actor {`,
    `      fromForumId
      toForumId
      sanctionKind
      expiresAt
      change
      occurredAt
      subject {
        id
        username
        displayName
        avatarUrl
      }
      actor {`,
  ],
  [
    `    topAction
    moderators {`,
    `    topAction
    canViewPeople
    moderators {`,
  ],
]);

change("features/forum/forum-journal-model.ts", [
  [
    `  answer_cleared: "Знято прийняту відповідь",
};`,
    `  answer_cleared: "Знято прийняту відповідь",
  sanction_issued: "Видано санкцію",
  sanction_revoked: "Скасовано санкцію",
  ban_issued: "Видано бан",
  ban_lifted: "Знято бан",
  ban_appeal_submitted: "Подано апеляцію",
  ban_appeal_accepted: "Апеляцію задоволено",
  ban_appeal_rejected: "Апеляцію відхилено",
  signature_banned: "Заборонено підпис",
  signature_ban_lifted: "Знято заборону підпису",
  premoderation_set: "Змінено премодерацію",
  forum_created: "Створено розділ",
  forum_updated: "Змінено розділ",
  category_created: "Створено категорію",
  category_updated: "Змінено категорію",
  ranking_settings_updated: "Змінено рейтинг тем",
  report_settings_updated: "Змінено автоприховування",
  signatures_switched: "Змінено доступність підписів",
  trash_settings_updated: "Змінено зберігання в кошику",
};

const SANCTIONS: Readonly<Record<string, string>> = {
  WARNING: "Попередження",
  READ_ONLY: "Лише читання",
};

const SETTINGS: Readonly<Record<string, string>> = {
  autoHideThreshold: "поріг скарг",
  from: "було",
  to: "стало",
  enabled: "увімкнено",
  mode: "режим",
  threshold: "поріг",
};

const VALUES: Readonly<Record<string, string>> = {
  true: "так",
  false: "ні",
  OFF: "вимкнено",
  NEWCOMERS: "новачки",
  ALL: "усі",
};

/** «mode=ALL;threshold=1» → «режим: усі, поріг: 1». */
export function journalChange(change: string): string {
  return change
    .split(";")
    .map((pair) => {
      const [name, value = ""] = pair.split("=");
      return \`\${SETTINGS[name] ?? name}: \${VALUES[value] ?? value}\`;
    })
    .join(", ");
}`,
  ],
  [
    `  return {
    kind: kind === "TOPICS" || kind === "POSTS" ? kind : "ALL",`,
    `  return {
    kind: isKind(kind) ? kind : "ALL",`,
  ],
  [
    `const ID = /^[0-9a-f-]{36}$/i;`,
    `const ID = /^[0-9a-f-]{36}$/i;

function isKind(value: string): value is ForumJournalKind {
  return ["TOPICS", "POSTS", "USERS", "SYSTEM"].includes(value);
}`,
  ],
  [
    `  forumId: string;
  topicTitle?: string | null;`,
    `  forumId?: string | null;
  subject?: ForumMemberName | null;
  sanctionKind?: string | null;
  expiresAt?: string | null;
  change?: string | null;
  topicTitle?: string | null;`,
  ],
  [
    `export function journalObject(entry: JournalEntry): string {
  const title`,
    `export function journalObject(
  entry: JournalEntry,
  sections: Readonly<Record<string, string>> = {},
): string {
  if (entry.subject) return \`Учасник: \${forumMemberName(entry.subject)}\`;
  if (SETTING_ACTIONS.has(entry.action)) {
    const section = entry.forumId ? sections[entry.forumId] : null;
    return section ? \`Розділ «\${section}»\` : "Налаштування форуму";
  }
  if (USER_ACTIONS.has(entry.action)) return "Учасник";
  const title`,
  ],
  [
    `export function journalActor(`,
    `const SETTING_ACTIONS = new Set([
  "premoderation_set",
  "forum_created",
  "forum_updated",
  "category_created",
  "category_updated",
  "ranking_settings_updated",
  "report_settings_updated",
  "signatures_switched",
  "trash_settings_updated",
]);
const USER_ACTIONS = new Set([
  "sanction_issued",
  "sanction_revoked",
  "ban_issued",
  "ban_lifted",
  "ban_appeal_submitted",
  "ban_appeal_accepted",
  "ban_appeal_rejected",
  "signature_banned",
  "signature_ban_lifted",
]);

export function journalActor(`,
  ],
  [
    `    parts.push(\`\${name(entry.fromForumId)} → \${name(entry.toForumId)}\`);
  }`,
    `    parts.push(\`\${name(entry.fromForumId)} → \${name(entry.toForumId)}\`);
  }
  if (entry.sanctionKind) {
    parts.push(SANCTIONS[entry.sanctionKind] ?? entry.sanctionKind);
  }
  if (entry.expiresAt) {
    const until = new Date(entry.expiresAt);
    if (Number.isFinite(until.getTime())) {
      parts.push(\`до \${until.toLocaleDateString("uk-UA")}\`);
    }
  }
  if (entry.change) parts.push(journalChange(entry.change));`,
  ],
  [
    `      sections[entry.forumId] ?? "",
      journalObject(entry),`,
    `      (entry.forumId && sections[entry.forumId]) || "",
      journalObject(entry, sections),`,
  ],
]);

const page = "app/community/moderation/journal/page.tsx";
change(page, [
  [
    ` * Members and guests get the ordinary 404. Forum events only: sanctions keep
 * their own journal; user and system events belong to other modules.`,
    ` * Members and guests get the ordinary 404. «Користувачі» is offered only to
 * those who may read sanctions; the sanctions journal keeps its own page.`,
  ],
  [
    `  { kind: "POSTS", label: "Дописи" },
] as const;`,
    `  { kind: "POSTS", label: "Дописи" },
  { kind: "USERS", label: "Користувачі" },
  { kind: "SYSTEM", label: "Система" },
] as const;`,
  ],
  [
    `          {KINDS.map(({ kind, label }) => (`,
    `          {KINDS.filter(
            ({ kind }) => kind !== "USERS" || summary.canViewPeople,
          ).map(({ kind, label }) => (`,
  ],
]);
{
  const url = new URL(page, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  const swap = (pattern, to) => {
    if (!pattern.test(text)) throw new Error(`${page}: ${pattern}`);
    text = text.replace(pattern, () => to);
  };
  swap(
    /\{journalObject\(entry\)\}\n(\s+)<\/Link>\n(\s+)\) : \(\n\s+journalObject\(entry\)\n/,
    `{journalObject(entry, names)}
                          </Link>
                        ) : entry.subject ? (
                          <Link
                            href={\`/profile/\${entry.subject.username}\`}
                            className="hover:underline"
                          >
                            {journalObject(entry, names)}
                          </Link>
                        ) : (
                          journalObject(entry, names)
`,
  );
  swap(
    /\{names\[entry\.forumId\] \?\? ""\}/,
    `{(entry.forumId && names[entry.forumId]) || ""}`,
  );
  writeFileSync(
    url,
    raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text,
  );
}

change("app/community/moderation/sanctions/page.tsx", [
  [
    `  { label: "Дописи", href: "/community/moderation/journal?kind=POSTS" },`,
    `  { label: "Дописи", href: "/community/moderation/journal?kind=POSTS" },
  { label: "Користувачі", href: "/community/moderation/journal?kind=USERS" },
  { label: "Система", href: "/community/moderation/journal?kind=SYSTEM" },`,
  ],
]);

writeFileSync(
  new URL("features/forum/forum-journal-model.spec.ts", root),
  `import { describe, expect, it } from "vitest";

import {
  journalChange,
  journalCsv,
  journalDetails,
  journalFilters,
  journalObject,
  type JournalEntry,
} from "./forum-journal-model";

const entry: JournalEntry = {
  action: "sanction_issued",
  automatic: false,
  actor: { username: "mod" },
  subject: { username: "member" },
  sanctionKind: "READ_ONLY",
  reason: "=1+1",
  occurredAt: "2026-12-01T10:00:00.000Z",
};

describe("forum journal model", () => {
  it("reads only known filters from the address", () => {
    expect(journalFilters({ kind: "USERS", days: "30" })).toMatchObject({
      kind: "USERS",
      days: 30,
    });
    expect(
      journalFilters({ kind: "x", action: "toString", forum: "1" }),
    ).toMatchObject({ kind: "ALL", action: null, forumId: null });
  });

  it("describes events about members and settings", () => {
    expect(journalObject(entry)).toBe("Учасник: member");
    expect(journalDetails(entry, {})).toContain("Лише читання");
    expect(
      journalObject(
        { ...entry, subject: null, action: "premoderation_set", forumId: "f" },
        { f: "Новини" },
      ),
    ).toBe("Розділ «Новини»");
    expect(journalChange("mode=ALL;threshold=1")).toBe(
      "режим: усі, поріг: 1",
    );
  });

  it("does not let a cell run as a spreadsheet formula", () => {
    const csv = journalCsv(
      [{ ...entry, sanctionKind: null, reason: null, comment: "=1+1" }],
      {},
    );
    expect(csv).toContain(\`"'=1+1"\`);
  });
});
`,
);
console.log("journal web done");
