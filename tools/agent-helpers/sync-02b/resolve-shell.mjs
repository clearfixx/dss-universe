// SYNC-02B: resolves the shell conflicts of merging main into
// feature/app-shell-refinement. One bell: real mention notifications.
import { readFileSync, writeFileSync } from "node:fs";

const dir = "apps/web/src/components/shell";
const read = (file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const sub = (text, from, to) => {
  if (!text.includes(from)) throw new Error("not found: " + from.slice(0, 80));
  return text.replace(from, () => to);
};
/** Replaces each conflict block, in order, with what `pick` returns. */
const resolve = (text, picks) => {
  let index = 0;
  const result = text.replace(
    /^<<<<<<< HEAD\n([\s\S]*?)^=======\n([\s\S]*?)^>>>>>>> origin\/main\n/gm,
    (_, ours, theirs) => picks[index++](ours, theirs),
  );
  if (index !== picks.length) throw new Error(`expected ${picks.length}, got ${index}`);
  return result;
};

// ---- client shell: our two-zone header, main's mention count ----
const shell = `${dir}/dss-application-shell.tsx`;
let text = resolve(read(shell), [
  (ours) => ours.replace("  unreadCount = null,\n", "  unreadNotifications = 0,\n"),
  (ours) => ours + "  unreadNotifications?: number;\n",
  (ours) =>
    ours.replace(
      "<ShellHeaderActions unreadCount={unreadCount} />",
      "<ShellHeaderActions unreadNotifications={unreadNotifications} />",
    ),
]);
text = text.replace(/^  unreadCount\?: number \| null;\n/m, "");
text = text.replace(
  /^import \{ ShellNotificationsLink \} from "\.\/shell-notifications-link";\n/m,
  "",
);
writeFileSync(shell, text);

writeFileSync(
  `${dir}/shell-header-actions.tsx`,
  `"use client";

import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";

import { ShellNotificationsLink } from "./shell-notifications-link";

/**
 * Header icons with real counters only. The bell counts unread mention
 * notifications and opens them. Direct messages have no API yet, so that icon
 * stays disabled without a count.
 */
export function ShellHeaderActions({
  unreadNotifications,
}: {
  unreadNotifications: number;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled
        aria-label="Повідомлення: скоро"
      >
        <MessagesSquare aria-hidden="true" />
      </Button>
      <ShellNotificationsLink unread={unreadNotifications} />
    </div>
  );
}
`,
);

// ---- server shell ----
const session = `${dir}/session-application-shell.tsx`;
text = resolve(read(session), [
  () => `  const [viewerProgress, viewerStats, unreadNotifications] = viewer
    ? await Promise.all([
        loadViewerMenuProgress(viewer.id),
        loadViewerForumStats(),
        loadUnreadMentionCount(),
      ])
    : [null, null, 0];
  const [canAccessAdminDeck, canModerate] = viewer
    ? await Promise.all([
        loadAdminCommandDeckAccess(),
        loadForumModerationOverview()
          .then((overview) => Boolean(overview && overview !== "DENIED"))
          .catch(() => false),
      ])
    : [false, false];
`,
  (ours) =>
    ours.replace(
      "      unreadCount={feed?.unreadCount ?? null}\n",
      "      unreadNotifications={unreadNotifications}\n",
    ),
]);
text = sub(
  text,
  'import { loadViewerActivityFeed } from "@/features/activity/activity-data";\n',
  "",
);
writeFileSync(session, text);

// ---- server shell spec ----
const spec = `${dir}/session-application-shell.spec.tsx`;
text = resolve(read(spec), [
  () => `  moderation: vi.fn(),
  unread: vi.fn(),
}));

vi.mock("@/features/notifications/mention-data", () => ({
  loadUnreadMentionCount: mocks.unread,
`,
]);
text = sub(
  text,
  'vi.mock("@/features/activity/activity-data", () => ({ loadViewerActivityFeed: vi.fn().mockResolvedValue(null) }));\n',
  "",
);
text = sub(
  text,
  `    canModerate,
  }: {`,
  `    canModerate,
    unreadNotifications,
  }: {`,
);
text = sub(
  text,
  `    canModerate: boolean;
  }) =>`,
  `    canModerate: boolean;
    unreadNotifications: number;
  }) =>`,
);
text = sub(
  text,
  `        "data-moderation": String(canModerate),`,
  `        "data-moderation": String(canModerate),
        "data-unread": String(unreadNotifications),`,
);
text = sub(
  text,
  `  mocks.moderation.mockResolvedValue("DENIED");`,
  `  mocks.moderation.mockResolvedValue("DENIED");
  mocks.unread.mockResolvedValue(0);`,
);
text = sub(
  text,
  `    expect(mocks.moderation).not.toHaveBeenCalled();
  });`,
  `    expect(mocks.moderation).not.toHaveBeenCalled();
    expect(mocks.unread).not.toHaveBeenCalled();
    expect(html).toContain('data-unread="0"');
  });

  it("forwards the real unread mention count of a signed-in viewer", async () => {
    mocks.viewer.mockResolvedValue({ id: "u4", username: "member" });
    mocks.admin.mockResolvedValue(false);
    mocks.unread.mockResolvedValue(7);
    const html = renderToStaticMarkup(
      await DssApplicationShell({ children: "member" }),
    );
    expect(html).toContain('data-unread="7"');
    expect(mocks.unread).toHaveBeenCalledOnce();
  });`,
);
writeFileSync(spec, text);
