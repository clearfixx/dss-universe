import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { sub } from "../forum-feedback/sub.mjs";

const web = "apps/web/src";
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const header = (module, file, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: ${module}
 * 📄 File: ${file}
 *
 * 🎯 Purpose:
${purpose.map((line) => ` * ${line}`).join("\n")}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;

put(`${web}/graphql/operations/notifications.graphql`, `# Mention notifications of the signed-in member.
query MyMentions($page: Int!) {
  myMentions(page: $page) {
    total
    unread
    page
    totalPages
    items {
      id
      postId
      topicTitle
      postNumber
      createdAt
      readAt
      actor {
        id
        username
        displayName
        avatarUrl
      }
    }
  }
}

query MyUnreadMentionCount {
  myUnreadMentionCount
}

mutation MarkMentionRead($id: ID!) {
  markMentionRead(id: $id)
}

mutation MarkAllMentionsRead {
  markAllMentionsRead
}
`);

const data = `${web}/features/notifications/mention-data.ts`;
put(data, header("Web Notifications", data, [
  "Server-side reads of the member's mention notifications.",
  "",
  "⚠️ Important:",
  "The unread counter sits in the header of every page, so its failure must",
  "never break a page.",
]) + `import "server-only";

import { cookies } from "next/headers";
import { cache } from "react";

import { MyMentionsDocument, MyUnreadMentionCountDocument } from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

export async function mentionAuthContext() {
  const token = (await cookies()).get("dss_access_token")?.value;
  return token ? { headers: { authorization: \`Bearer \${token}\` } } : undefined;
}

export async function loadMentions(page: number) {
  const result = await getClient().query({
    query: MyMentionsDocument,
    variables: { page },
    context: await mentionAuthContext(),
    fetchPolicy: "no-cache",
  });
  return result.data?.myMentions ?? null;
}

export const loadUnreadMentionCount = cache(async (): Promise<number> => {
  try {
    const context = await mentionAuthContext();
    if (!context) return 0;
    const result = await getClient().query({
      query: MyUnreadMentionCountDocument,
      context,
      fetchPolicy: "no-cache",
    });
    return result.data?.myUnreadMentionCount ?? 0;
  } catch {
    return 0;
  }
});
`);

const actions = `${web}/features/notifications/mention-actions.ts`;
put(actions, `"use server";

` + header("Web Notifications", actions, [
  "Marks the member's own mentions as read; the API checks ownership.",
]) + `import { revalidatePath } from "next/cache";

import {
  MarkAllMentionsReadDocument,
  MarkMentionReadDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { mentionAuthContext } from "./mention-data";

export async function markMentionRead(id: string): Promise<boolean> {
  const context = await mentionAuthContext();
  if (!context) return false;
  try {
    await getClient().mutate({
      mutation: MarkMentionReadDocument,
      variables: { id },
      context,
    });
  } catch {
    return false;
  }
  revalidatePath("/notifications");
  return true;
}

export async function markAllMentionsRead(): Promise<void> {
  const context = await mentionAuthContext();
  if (!context) return;
  await getClient().mutate({ mutation: MarkAllMentionsReadDocument, context });
  revalidatePath("/notifications");
}
`);

const list = `${web}/features/notifications/mention-link.tsx`;
put(list, `"use client";

` + header("Web Notifications", list, [
  "The link from a notification to its post. Opening it marks it read.",
  "",
  "⚠️ Important:",
  "A plain link: reading is never recorded by a GET request, so prefetching",
  "cannot mark anything, and the link works if the mark fails.",
]) + `import Link from "next/link";
import type { ReactNode } from "react";

import { markMentionRead } from "./mention-actions";

export function MentionLink({
  id,
  postId,
  unread,
  className,
  children,
}: {
  id: string;
  postId: string;
  unread: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Link
      href={\`/community/forum/posts/\${postId}\`}
      prefetch={false}
      className={className}
      onClick={() => {
        if (unread) void markMentionRead(id);
      }}
    >
      {children}
    </Link>
  );
}
`);

const spec = `${web}/features/notifications/mention-link.spec.tsx`;
put(spec, `import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { markMentionRead } from "./mention-actions";
import { MentionLink } from "./mention-link";

vi.mock("./mention-actions", () => ({ markMentionRead: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.resetAllMocks();
});

describe("MentionLink", () => {
  it("leads to the post and marks an unread mention when opened", () => {
    render(
      <MentionLink id="n1" postId="p1" unread>
        Відкрити
      </MentionLink>,
    );
    const link = screen.getByRole("link", { name: "Відкрити" });
    expect(link).toHaveAttribute("href", "/community/forum/posts/p1");
    expect(markMentionRead).not.toHaveBeenCalled();
    fireEvent.click(link);
    expect(markMentionRead).toHaveBeenCalledWith("n1");
  });

  it("leaves a read mention alone", () => {
    render(
      <MentionLink id="n1" postId="p1" unread={false}>
        Відкрити
      </MentionLink>,
    );
    fireEvent.click(screen.getByRole("link"));
    expect(markMentionRead).not.toHaveBeenCalled();
  });
});
`);

const page = `${web}/app/notifications/page.tsx`;
put(page, header("Web Notifications", page, [
  "The member's notifications. Only mentions so far (owner 2026-11-28).",
]) + `import { AtSign, ChevronLeft, ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { loadSessionViewer } from "@/features/auth/session-data";
import { ForumAvatar } from "@/features/forum/forum-avatar";
import { forumWhen } from "@/features/forum/forum-format";
import { searchPage } from "@/features/forum/forum-search-model";
import { ForumStatePanel } from "@/features/forum/forum-states";
import { markAllMentionsRead } from "@/features/notifications/mention-actions";
import { loadMentions } from "@/features/notifications/mention-data";
import { MentionLink } from "@/features/notifications/mention-link";

export const metadata: Metadata = { title: "Сповіщення | DSS Universe" };

const PATH = "/notifications";

type Props = { searchParams: Promise<{ page?: string }> };

export default async function NotificationsRoute({ searchParams }: Props) {
  const requested = searchPage((await searchParams).page);
  if (!(await loadSessionViewer())) {
    redirect(\`/login?returnTo=\${encodeURIComponent(PATH)}\`);
  }
  const list = await loadMentions(requested);
  const items = list?.items ?? [];
  const href = (page: number) => (page > 1 ? \`\${PATH}?page=\${page}\` : PATH);

  return (
    <DssApplicationShell
      pageTitle={{ pathname: PATH, title: "Сповіщення" }}
      breadcrumbs={[{ label: "Сповіщення" }]}
    >
      <div className="mx-auto max-w-3xl space-y-4">
        <header className="flex flex-wrap items-center gap-3">
          <div className="min-w-0 flex-1">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Сповіщення
            </h1>
            <p className="text-sm text-slate-400" role="status">
              {list?.unread
                ? \`Непрочитаних: \${list.unread}\`
                : "Непрочитаних немає."}
            </p>
          </div>
          {list?.unread ? (
            <form action={markAllMentionsRead}>
              <button
                type="submit"
                className="h-10 rounded-lg border border-white/15 px-4 text-sm font-semibold text-white hover:border-violet-400"
              >
                Позначити все прочитаним
              </button>
            </form>
          ) : null}
        </header>

        <section
          aria-label="Згадки"
          className="overflow-hidden rounded-xl border border-white/[0.07] bg-card"
        >
          {items.length === 0 ? (
            <ForumStatePanel icon={<AtSign />} title="Поки що тиша">
              Коли хтось згадає вас у повідомленні, це з’явиться тут.
            </ForumStatePanel>
          ) : (
            <ul>
              {items.map((item) => {
                const unread = !item.readAt;
                const name =
                  item.actor?.displayName || item.actor?.username || "Учасник";
                return (
                  <li
                    key={item.id}
                    className="border-b border-white/[0.06] last:border-b-0"
                  >
                    <MentionLink
                      id={item.id}
                      postId={item.postId}
                      unread={unread}
                      className={\`flex gap-3 px-4 py-3 hover:bg-white/[0.04] \${
                        unread ? "bg-violet-500/10" : ""
                      }\`}
                    >
                      <ForumAvatar
                        member={item.actor ?? null}
                        className="size-10 shrink-0 text-xs"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm break-words text-slate-200">
                          <span className="font-semibold text-white">
                            {name}
                          </span>{" "}
                          — вас згадали у темі «{item.topicTitle}»
                        </span>
                        <span className="block text-xs text-slate-500">
                          Повідомлення #{item.postNumber} ·{" "}
                          {forumWhen(item.createdAt)}
                        </span>
                      </span>
                      {unread ? (
                        <span className="mt-1.5 size-2.5 shrink-0 rounded-full bg-violet-400">
                          <span className="sr-only">Непрочитане</span>
                        </span>
                      ) : null}
                    </MentionLink>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {list && list.totalPages > 1 ? (
          <nav
            aria-label="Сторінки"
            className="flex items-center justify-center gap-2"
          >
            {list.page > 1 ? (
              <Link
                href={href(list.page - 1)}
                aria-label="Попередня сторінка"
                className="flex size-9 items-center justify-center rounded-lg border border-white/10 hover:border-violet-400"
              >
                <ChevronLeft className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
            <span className="text-sm text-slate-300">
              Сторінка {list.page} з {list.totalPages}
            </span>
            {list.page < list.totalPages ? (
              <Link
                href={href(list.page + 1)}
                aria-label="Наступна сторінка"
                className="flex size-9 items-center justify-center rounded-lg border border-white/10 hover:border-violet-400"
              >
                <ChevronRight className="size-4" aria-hidden="true" />
              </Link>
            ) : null}
          </nav>
        ) : null}
      </div>
    </DssApplicationShell>
  );
}
`);

// ---- header bell: its own component, so the shell diff stays small ----
const bell = `${web}/components/shell/shell-notifications-link.tsx`;
put(bell, header("Web Shell", bell, [
  "The header bell with the number of unread notifications.",
]) + `import { Bell } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export function ShellNotificationsLink({ unread }: { unread: number }) {
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link
        href="/notifications"
        aria-label={
          unread ? \`Сповіщення, непрочитаних: \${unread}\` : "Сповіщення"
        }
      >
        <Bell aria-hidden="true" />
        {unread ? (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] leading-none font-bold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
`);

const session = `${web}/components/shell/session-application-shell.tsx`;
sub(session, `  const canAccessAdminDeck = viewer
    ? await loadAdminCommandDeckAccess()
    : false;`, `  const [canAccessAdminDeck, unreadNotifications] = viewer
    ? await Promise.all([
        loadAdminCommandDeckAccess(),
        loadUnreadMentionCount(),
      ])
    : [false, 0];`);
sub(session, `      canAccessAdminDeck={canAccessAdminDeck}
      toolbar`, `      canAccessAdminDeck={canAccessAdminDeck}
      unreadNotifications={unreadNotifications}
      toolbar`);
sub(session, `import { loadShellVariant } from "@/features/appearance/appearance-data";`, `import { loadShellVariant } from "@/features/appearance/appearance-data";
import { loadUnreadMentionCount } from "@/features/notifications/mention-data";`);
