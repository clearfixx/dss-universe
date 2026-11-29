"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Notifications
 * 📄 File: apps/web/src/features/notifications/mention-link.tsx
 *
 * 🎯 Purpose:
 * The link from a notification to its post. Opening it marks it read.
 *
 * ⚠️ Important:
 * A plain link: reading is never recorded by a GET request, so prefetching
 * cannot mark anything, and the link works if the mark fails.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import Link from "next/link";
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
      href={`/community/forum/posts/${postId}`}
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
