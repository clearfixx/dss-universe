/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bookmark-list.tsx
 *
 * 🎯 Purpose:
 * The «Закладки» tab of «Мої підписки» (owner 2026-11-30).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";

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
            href={`/community/forum/posts/${item.postId}`}
            className="font-semibold text-white hover:text-violet-200"
          >
            {item.topicTitle} · #{item.postNumber}
          </Link>
          <p className="mt-1 line-clamp-2 text-sm text-slate-300">
            {item.excerpt ?? "Текст відкривається на сторінці теми."}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {item.author?.displayName || item.author?.username || "Учасник"} ·{" "}
            {item.forumTitle} · збережено {forumWhen(item.savedAt as string)}
          </p>
        </li>
      ))}
    </ul>
  );
}
