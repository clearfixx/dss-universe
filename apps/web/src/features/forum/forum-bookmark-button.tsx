"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-bookmark-button.tsx
 *
 * 🎯 Purpose:
 * The bookmark toggle under a forum post (owner action-bar mockup).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Bookmark } from "lucide-react";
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
    ? `Прибрати допис #${postNumber} із закладок`
    : `Додати допис #${postNumber} в закладки`;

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
