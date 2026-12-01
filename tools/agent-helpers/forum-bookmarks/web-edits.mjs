// One-off edit: forum post bookmarks (web). Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const web = "apps/web/src/";
const pending = new Map();
function edit(file, pairs) {
  let text =
    pending.get(web + file) ??
    readFileSync(web + file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  pending.set(web + file, text);
}
const header = (file, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/${file}
 *
 * 🎯 Purpose:
${purpose}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;
const created = new Map();

edit("graphql/operations/forum.graphql", [
  [
    `  autoHidden
  replyToNumber`,
    `  autoHidden
  viewerBookmarked
  replyToNumber`,
  ],
]);

created.set(
  web + "graphql/operations/forum-bookmarks.graphql",
  `mutation SetForumPostBookmark($postId: ID!, $saved: Boolean!) {
  setForumPostBookmark(postId: $postId, saved: $saved)
}

query MyForumBookmarks($page: Int!, $limit: Int!) {
  myForumBookmarks(page: $page, limit: $limit) {
    total
    items {
      postId
      postNumber
      topicId
      topicTitle
      forumTitle
      author {
        username
        displayName
      }
      excerpt
      savedAt
    }
  }
}
`,
);

const actions = "features/forum/forum-bookmark-actions.ts";
created.set(
  web + actions,
  `"use server";

` +
    header(
      actions,
      ` * Saving and removing a forum post bookmark, and the member's list.`,
    ) +
    `import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";

import {
  MyForumBookmarksDocument,
  SetForumPostBookmarkDocument,
} from "@/gql/graphql";
import { getClient } from "@/lib/apollo/rsc-client";

import { forumResult, ForumSignInRequired } from "./forum-errors";

async function signedIn() {
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) throw new ForumSignInRequired();
  return { headers: { authorization: \`Bearer \${token}\` } };
}

export async function setForumBookmark(postId: string, saved: boolean) {
  return forumResult(async () => {
    const { data } = await getClient().mutate({
      mutation: SetForumPostBookmarkDocument,
      variables: { postId, saved },
      context: await signedIn(),
    });
    revalidatePath("/community/following");
    return data?.setForumPostBookmark ?? saved;
  });
}

/** Null when the list cannot be read. */
export async function loadForumBookmarks(page: number, limit: number) {
  try {
    const { data } = await getClient().query({
      query: MyForumBookmarksDocument,
      variables: { page, limit },
      context: await signedIn(),
      fetchPolicy: "no-cache",
    });
    return data?.myForumBookmarks ?? null;
  } catch {
    return null;
  }
}
`,
);

const button = "features/forum/forum-bookmark-button.tsx";
created.set(
  web + button,
  `"use client";

` +
    header(
      button,
      ` * The bookmark toggle under a forum post (owner action-bar mockup).`,
    ) +
    `import { Bookmark } from "lucide-react";
import { useState, useTransition } from "react";

import { cn } from "@/lib/utils";

import { setForumBookmark } from "./forum-bookmark-actions";

export function ForumBookmarkButton({
  postId,
  postNumber,
  saved,
  signedIn,
  className,
}: {
  postId: string;
  postNumber: number;
  saved: boolean;
  signedIn: boolean;
  className: string;
}) {
  const [on, setOn] = useState(saved);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const label = on
    ? \`Прибрати допис #\${postNumber} із закладок\`
    : \`Додати допис #\${postNumber} в закладки\`;

  function toggle() {
    setError(null);
    start(async () => {
      const result = await setForumBookmark(postId, !on);
      if (result.ok) setOn(result.data);
      else setError(result.error.message);
    });
  }

  return (
    <>
      <button
        type="button"
        className={cn(className, on && "text-violet-300")}
        aria-pressed={on}
        aria-label={label}
        title={signedIn ? label : "Увійдіть, щоб зберігати дописи"}
        disabled={!signedIn || pending}
        onClick={toggle}
      >
        <Bookmark
          className={cn("size-4", on && "fill-current")}
          aria-hidden="true"
        />
      </button>
      {error ? (
        <span role="alert" className="text-xs text-rose-300">
          {error}
        </span>
      ) : null}
    </>
  );
}
`,
);

const spec = "features/forum/forum-bookmark-button.spec.tsx";
created.set(
  web + spec,
  header(spec, ` * Verifies the bookmark toggle.`) +
    `import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("./forum-bookmark-actions", () => ({
  setForumBookmark: vi.fn((_id: string, saved: boolean) =>
    Promise.resolve({ ok: true, data: saved }),
  ),
}));

import { setForumBookmark } from "./forum-bookmark-actions";
import { ForumBookmarkButton } from "./forum-bookmark-button";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const props = { postId: "p1", postNumber: 3, className: "" };

describe("ForumBookmarkButton", () => {
  it("saves and then removes the bookmark", async () => {
    render(<ForumBookmarkButton {...props} saved={false} signedIn />);
    const button = screen.getByRole("button");
    fireEvent.click(button);
    await waitFor(() =>
      expect(button.getAttribute("aria-pressed")).toBe("true"),
    );
    expect(setForumBookmark).toHaveBeenLastCalledWith("p1", true);
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() =>
      expect(button.getAttribute("aria-pressed")).toBe("false"),
    );
    expect(setForumBookmark).toHaveBeenLastCalledWith("p1", false);
  });

  it("is disabled for a guest", () => {
    render(<ForumBookmarkButton {...props} saved={false} signedIn={false} />);
    expect(screen.getByRole("button")).toBeDisabled();
  });
});
`,
);

const list = "features/forum/forum-bookmark-list.tsx";
created.set(
  web + list,
  header(
    list,
    ` * The «Закладки» tab of «Мої підписки» (owner 2026-11-30).`,
  ) +
    `import Link from "next/link";

import type { MyForumBookmarksQuery } from "@/gql/graphql";

import { forumWhen } from "./forum-format";

type Item = MyForumBookmarksQuery["myForumBookmarks"]["items"][number];

export function ForumBookmarkList({ items }: { items: readonly Item[] }) {
  return (
    <ul>
      {items.map((item) => (
        <li
          key={item.postId}
          className="border-b border-white/[0.06] px-4 py-3 last:border-b-0"
        >
          <Link
            href={\`/community/forum/posts/\${item.postId}\`}
            className="font-semibold text-white hover:text-violet-200"
          >
            {item.topicTitle} · #{item.postNumber}
          </Link>
          <p className="mt-1 line-clamp-2 text-sm text-slate-300">
            {item.excerpt ?? "Текст відкривається на сторінці теми."}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {item.author?.displayName || item.author?.username || "Учасник"} ·{" "}
            {item.forumTitle} · збережено{" "}
            {forumWhen(item.savedAt as string)}
          </p>
        </li>
      ))}
    </ul>
  );
}
`,
);

edit("features/forum/forum-post-action-bar.tsx", [
  [
    `  canReport = false,
`,
    `  canReport = false,
  signedIn = false,
`,
  ],
  [
    `  canReport?: boolean;
`,
    `  canReport?: boolean;
  /** Bookmarks need an account. */
  signedIn?: boolean;
`,
  ],
]);

let bar = pending.get(web + "features/forum/forum-post-action-bar.tsx");
const placeholder = /\n *<button\n(?:(?!<button)[\s\S])*?title="Закладки — скоро"[\s\S]*?<\/button>/;
if (!placeholder.test(bar)) throw new Error("bookmark placeholder");
const className = /<button(?:(?!<button)[\s\S])*?title="Закладки — скоро"[\s\S]*?<\/button>/
  .exec(bar)[0]
  .match(/className=(\{[^}]*\}|"[^"]*")/)[1];
bar = bar.replace(
  placeholder,
  () => `
        <ForumBookmarkButton
          postId={post.id}
          postNumber={post.number}
          saved={post.viewerBookmarked ?? false}
          signedIn={signedIn && visible}
          className=${className}
        />`,
);
bar = bar.replace(
  "  documentJson?: string | null;\n",
  "  documentJson?: string | null;\n    viewerBookmarked?: boolean;\n",
);
if (!/^ {2}Bookmark,\n|[ {]Bookmark[,}]/m.test(bar.replace(/ForumBookmarkButton/g, ""))) {
  console.log("note: no Bookmark icon import left");
}
bar = bar.replace(
  'import { forumQuoteNode',
  'import { ForumBookmarkButton } from "./forum-bookmark-button";\nimport { forumQuoteNode',
);
pending.set(web + "features/forum/forum-post-action-bar.tsx", bar);

edit("features/forum/forum-post-card.tsx", [
  [
    `            canReport={Boolean(viewerId)`,
    `            signedIn={Boolean(viewerId)}
            canReport={Boolean(viewerId)`,
  ],
]);

edit("app/community/following/page.tsx", [
  [
    ` * which already drops topics the viewer can no longer see. Tag
 * subscriptions have no API yet and stay «скоро».`,
    ` * which already drops topics the viewer can no longer see. «Закладки» lists
 * the member's saved posts (owner 2026-11-30). Tag subscriptions have no API
 * yet and stay «скоро».`,
  ],
  [
    `import { forumCount }`,
    `import { loadForumBookmarks } from "@/features/forum/forum-bookmark-actions";
import { ForumBookmarkList } from "@/features/forum/forum-bookmark-list";
import { forumCount }`,
  ],
  [
    `type FollowTab = "topics" | "sections";`,
    `type FollowTab = "topics" | "sections" | "bookmarks";`,
  ],
  [
    `  collection: ForumViewerCollection;
  empty`,
    `  /** Absent for bookmarks, which list posts rather than topics. */
  collection?: ForumViewerCollection;
  empty`,
  ],
  [
    `      "Тут з’являться нові теми з розділів, за якими ви стежите. Натисніть «Стежити» на сторінці розділу.",
  },
];`,
    `      "Тут з’являться нові теми з розділів, за якими ви стежите. Натисніть «Стежити» на сторінці розділу.",
  },
  {
    id: "bookmarks",
    label: "Закладки",
    empty:
      "У вас ще немає закладок. Натисніть значок закладки під дописом на форумі.",
  },
];`,
  ],
]);

let page = pending.get(web + "app/community/following/page.tsx");
const from = page.indexOf("  const [current, other] = await Promise.all([");
const to = page.indexOf("  const href = (id: FollowTab");
if (from < 0 || to < 0) throw new Error("following loader");
page =
  page.slice(0, from) +
  `  // The open tab loads its page; the others only their totals.
  const [topics, sections, bookmarks] = await Promise.all([
    loadViewerForumTopics("SUBSCRIBED", tab.id === "topics" ? page : 1),
    loadViewerForumTopics(
      "FOLLOWED_SECTIONS",
      tab.id === "sections" ? page : 1,
    ),
    loadForumBookmarks(tab.id === "bookmarks" ? page : 1, FORUM_PAGE_SIZE),
  ]);
  const totals: Record<FollowTab, number> = {
    topics: topics?.total ?? 0,
    sections: sections?.total ?? 0,
    bookmarks: bookmarks?.total ?? 0,
  };
  const items =
    (tab.id === "topics" ? topics?.items : sections?.items) ?? [];
  const saved = bookmarks?.items ?? [];
  const empty = tab.id === "bookmarks" ? !saved.length : !items.length;
  const pages = Math.max(1, Math.ceil(totals[tab.id] / FORUM_PAGE_SIZE));
` +
  page.slice(to);
page = page.replace(
  "          {items.length === 0 ? (",
  "          {empty ? (",
);
page = page.replace(
  `          ) : (
            <ul>
              {items.map(`,
  `          ) : tab.id === "bookmarks" ? (
            <ForumBookmarkList items={saved} />
          ) : (
            <ul>
              {items.map(`,
);
page = page.replace(
  "Теми, за якими ви стежите, і нове в розділах, на які ви підписані.",
  "Теми, за якими ви стежите, нове в розділах і збережені дописи.",
);
pending.set(web + "app/community/following/page.tsx", page);

for (const [path, text] of [...pending, ...created]) writeFileSync(path, text);
console.log(pending.size, "edited,", created.size, "created");
