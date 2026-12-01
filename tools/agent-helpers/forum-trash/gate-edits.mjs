// One-off: shows exact conditions on locked blocks and files.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/web/src/", import.meta.url);
function change(path, transform) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const next = transform(raw.replaceAll("\r\n", "\n"));
  writeFileSync(
    url,
    raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next,
  );
}
function edit(path, from, to) {
  change(path, (text) => {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    return text.replace(from, () => to);
  });
}
function cut(path, startMarker, endMarker, replacement) {
  change(path, (text) => {
    const start = text.indexOf(startMarker);
    const end = text.indexOf(endMarker, start);
    if (start < 0 || end < 0) throw new Error(`${path}: ${startMarker}`);
    return text.slice(0, start) + replacement + text.slice(end);
  });
}

const view = "features/forum/forum-document.tsx";
cut(
  view,
  `            <div
              key={part.key}
              className="flex items-center gap-3 rounded-xl border border-dashed`,
  `          )
        ) : (`,
  `            <div
              key={part.key}
              className="flex items-start gap-3 rounded-xl border border-dashed border-white/15 bg-white/5 p-4 text-sm text-slate-400"
            >
              <LockKeyhole
                className="mt-0.5 size-5 shrink-0 text-violet-300"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <p className="font-semibold text-slate-200">
                  Прихований контент.
                </p>
                <ForumGateNotice
                  gateId={
                    typeof part.gate.attrs?.gateId === "string"
                      ? part.gate.attrs.gateId
                      : null
                  }
                />
              </div>
            </div>
`,
);
edit(
  view,
  `import { forumFileUrl } from "./forum-file-url";`,
  `import { forumFileUrl } from "./forum-file-url";
import { ForumGateNotice } from "./forum-gate-notice";`,
);

const files = "features/forum/forum-post-files.tsx";
edit(files, `  const locked: string[][] = [];`, `  const locked: string[] = [];`);
cut(
  files,
  `        const unmet = Array.isArray`,
  `      }
    }
    node.content?.forEach(visit);`,
  `        locked.push(node.attrs.gateId);
`,
);
edit(
  files,
  `        {locked.map((unmet, index) => (`,
  `        {locked.map((gateId, index) => (`,
);
cut(
  files,
  `              <p className="text-xs text-slate-400">
                {unmet.length`,
  `            </div>
          </li>`,
  `              <div className="text-xs text-slate-400">
                <ForumGateNotice gateId={gateId} />
              </div>
`,
);
cut(files, `const REQUIREMENTS`, `type GateNode`, "");
edit(
  files,
  `import { forumFileUrl } from "./forum-file-url";`,
  `import { forumFileUrl } from "./forum-file-url";
import { ForumGateNotice } from "./forum-gate-notice";`,
);

const data = "features/forum/forum-data.ts";
edit(
  data,
  `/** The forum topic linked to a news article`,
  `const MAX_GATES = 30;

/**
 * Exact conditions of locked content, for signed-in readers. A policy that
 * cannot be read is left out and its block keeps the general wording.
 */
export async function loadForumGates(
  ids: readonly string[],
): Promise<Record<string, ForumGate>> {
  if (!ids.length || !(await hasSession())) return {};
  const loaded = await Promise.all(
    ids.slice(0, MAX_GATES).map(async (id) => {
      try {
        const { evaluateContentGate: result } = await moderatorData(
          ForumGateConditionsDocument,
          { id },
        );
        const gate: ForumGate = {
          operator: result.gate.operator,
          requirements: result.gate.requirements,
          unmet: result.unmet,
          notice: result.notice,
        };
        return [id, gate] as const;
      } catch {
        return null;
      }
    }),
  );
  return Object.fromEntries(loaded.filter((entry) => entry !== null));
}

/** The forum topic linked to a news article`,
);
edit(
  data,
  `  ForumModerationJournalDocument,\n`,
  `  ForumGateConditionsDocument,
  ForumModerationJournalDocument,
`,
);
edit(
  data,
  `import { toForumError } from "./forum-errors";`,
  `import { toForumError } from "./forum-errors";
import type { ForumGate } from "./forum-gate-model";`,
);
// The shared reader serves more than the moderator screens.
change(data, (text) => text.replaceAll("moderatorData", "sessionData"));

const topic = "app/community/forum/topics/[topicId]/page.tsx";
edit(
  topic,
  `  const pageHref = (target: number, order`,
  `  const gates = await loadForumGates(
    lockedForumGateIds(posts.items.map((post) => post.documentJson)),
  );
  const pageHref = (target: number, order`,
);
edit(
  topic,
  `          {openingPost ? renderPost(openingPost) : null}`,
  `          <ForumGates signedIn={viewer !== null} byId={gates}>
            {openingPost ? renderPost(openingPost) : null}
          </ForumGates>`,
);
edit(
  topic,
  `              {replyPosts.map((post) => renderPost(post, true))}`,
  `              <ForumGates signedIn={viewer !== null} byId={gates}>
                {replyPosts.map((post) => renderPost(post, true))}
              </ForumGates>`,
);
edit(
  topic,
  `  loadForumCategories,\n`,
  `  loadForumCategories,
  loadForumGates,
`,
);
edit(
  topic,
  `import { ForumPostCard } from "@/features/forum/forum-post-card";`,
  `import { ForumPostCard } from "@/features/forum/forum-post-card";
import { lockedForumGateIds } from "@/features/forum/forum-gate-model";
import { ForumGates } from "@/features/forum/forum-gate-notice";`,
);

edit(
  "features/forum/forum-document.spec.tsx",
  `getByText("Прихований блок.")`,
  `getByText("Прихований контент.")`,
);
edit(
  "features/forum/forum-post-files.spec.tsx",
  `    expect(screen.getByText("Не виконано умови: репутація.")).toBeTruthy();`,
  `    expect(
      screen.getByText("Відкриється, коли виконаєте умови автора."),
    ).toBeTruthy();`,
);
console.log("gate edits applied");
