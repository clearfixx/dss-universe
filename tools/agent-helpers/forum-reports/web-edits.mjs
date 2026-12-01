// One-off edit: the report button on posts and the queue on the front page.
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
const web = "apps/web/src/";

edit(web + "features/forum/forum-mod-queue.tsx", [
  [`              "hide",\n`, `              "HIDE",\n`],
  [
    `              values.reason?.trim() || \`Скарга: \${reason}\`,
            )`,
    `              values.reason?.trim() || \`Скарга: \${reason}\`,
              "/community",
            )`,
  ],
]);

const bar = web + "features/forum/forum-post-action-bar.tsx";
edit(bar, [
  [
    `  | "ban"
  | "network";`,
    `  | "ban"
  | "network"
  | "report";`,
  ],
  [
    `  ban = null,
}: {`,
    `  ban = null,
  canReport = false,
}: {`,
  ],
  [
    `  /** Set when the viewer may ban this author permanently. */`,
    `  /** A signed-in member looking at somebody else's post. */
  canReport?: boolean;
  /** Set when the viewer may ban this author permanently. */`,
  ],
  [
    `  const hasMenu =
    canAccept || staffMenu || (abilities.purge && !purged) || ban !== null;`,
    `  const reportable = canReport && visible;
  const hasMenu =
    canAccept ||
    staffMenu ||
    reportable ||
    (abilities.purge && !purged) ||
    ban !== null;`,
  ],
  [
    `          <DropdownMenuContent align="start" className="w-56">
            {canAccept`,
    `          <DropdownMenuContent align="start" className="w-56">
            {reportable
              ? menuItem(
                  "report",
                  <Flag aria-hidden="true" />,
                  "Поскаржитися",
                )
              : null}
            {canAccept`,
  ],
  [
    `      <ForumActionDialog
        {...dialogProps("restrict")}`,
    `      <ForumActionDialog
        {...dialogProps("report")}
        title="Поскаржитися на допис"
        description={\`Допис #\${post.number}. Скаргу побачать модератори розділу; автор не дізнається, хто її надіслав.\`}
        confirmLabel="Надіслати скаргу"
        fields={[
          {
            name: "category",
            label: "Причина",
            kind: "select",
            required: true,
            options: REPORT_REASONS.map(({ id, label }) => ({
              value: id,
              label,
            })),
          },
          {
            name: "comment",
            label: "Пояснення",
            kind: "textarea",
            hint: "Для причини «інше» пояснення обов’язкове. До 500 символів.",
          },
        ]}
        run={(values) =>
          reportForumPost(
            post.id,
            values.category as ForumReportCategory,
            values.comment ?? "",
          )
        }
      />
      <ForumActionDialog
        {...dialogProps("restrict")}`,
  ],
  [`  MoreHorizontal,\n`, `  Flag,\n  MoreHorizontal,\n`],
  [
    `import { cn }`,
    `import type { ForumReportCategory } from "@/gql/graphql";
import { cn }`,
  ],
  [
    `import { ForumActionDialog`,
    `import { reportForumPost } from "./forum-report-actions";
import { REPORT_REASONS } from "./forum-report-model";
import { ForumActionDialog`,
  ],
]);

edit(web + "features/forum/forum-post-card.tsx", [
  [
    `            canReply={canReply}
            ban={`,
    `            canReply={canReply}
            canReport={Boolean(viewerId) && post.author?.id !== viewerId}
            ban={`,
  ],
]);

// Existing component tests render the bar without the report action.
const spec = web + "features/forum/forum-moderation.spec.tsx";
edit(spec, [
  [
    `vi.mock("./forum-actions", () => ({}));`,
    `vi.mock("./forum-actions", () => ({}));
vi.mock("./forum-report-actions", () => ({}));`,
  ],
]);

const data = web + "features/forum/forum-data.ts";
let text = readFileSync(data, "utf8").replace(/\r\n/g, "\n");
text = text.replace(
  '  CommunityPulseDocument,\n} from "@/gql/graphql";',
  '  CommunityPulseDocument,\n  ForumReportQueueDocument,\n} from "@/gql/graphql";',
);
text += `
/** Moderators only: the posts waiting for their decision. */
export async function loadForumReportQueue(limit = 5) {
  return orNull(async () => {
    const result = await getClient().query({
      query: ForumReportQueueDocument,
      variables: { limit },
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.forumReportQueue ?? null;
  });
}
`;
writeFileSync(data, text);

const hub = web + "app/community/(hub)/page.tsx";
edit(hub, [
  [
    `  const topScorers = (weeklyTop ?? []).filter(`,
    `  // The queue is for moderators; ban appeals are decided by administrators.
  const [reportQueue, banAppeals] = await Promise.all([
    moderation ? loadForumReportQueue(5) : null,
    administers ? loadBanAppeals("PENDING", 1).catch(() => null) : null,
  ]);
  const topScorers = (weeklyTop ?? []).filter(`,
  ],
  [
    `            <section aria-label="Розділи форуму" className="space-y-3">`,
    `            {reportQueue ? (
              <ForumModQueue
                queue={reportQueue}
                appeals={
                  banAppeals
                    ? {
                        total: banAppeals.total,
                        items: banAppeals.items.slice(0, 5).map((appeal) => ({
                          id: appeal.id,
                          name: appeal.subjectName,
                          createdAt: String(appeal.submittedAt),
                        })),
                      }
                    : null
                }
              />
            ) : null}

            <section aria-label="Розділи форуму" className="space-y-3">`,
  ],
  [
    `  loadCommunityPulse,`,
    `  loadCommunityPulse,
  loadForumReportQueue,`,
  ],
  [
    `import { QuickSettingsButton }`,
    `import { loadBanAppeals } from "@/features/command-deck/command-deck-data";
import { ForumModQueue } from "@/features/forum/forum-mod-queue";
import { QuickSettingsButton }`,
  ],
]);
