"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-post-thanks.tsx
 *
 * 🎯 Purpose:
 * «Подякувати» at the bottom of a post and, after the first thanks, the
 * «Подякували» block: up to five overlapping avatars, «+N» and every name
 * (owner 2026-12-03).
 *
 * ⚠️ Important:
 * Members only, never on one's own post; guests just read the block.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ThumbsUp } from "lucide-react";
import Link from "next/link";
import { useState, useTransition } from "react";

import {
  Avatar,
  AvatarFallback,
  AvatarGroup,
  AvatarGroupCount,
  AvatarImage,
} from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { ForumPostFieldsFragment } from "@/gql/graphql";

import { forumInitials } from "./forum-avatar";
import { forumMemberName } from "./forum-format";
import { setForumPostThanks } from "./forum-thanks-actions";

const SHOWN_AVATARS = 5;

export function ForumPostThanks({
  postId,
  thanks,
  canThank,
  path,
}: {
  postId: string;
  thanks: ForumPostFieldsFragment["thanks"];
  canThank: boolean;
  path: string;
}) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const { members, total, viewerThanked } = thanks;

  if (!canThank && total === 0) return null;

  function toggle() {
    setError(null);
    start(async () => {
      const result = await setForumPostThanks(postId, !viewerThanked, path);
      if (!result.ok) setError(result.error.message);
    });
  }

  return (
    <div className="space-y-2">
      {canThank ? (
        <Button
          type="button"
          variant={viewerThanked ? "secondary" : "outline"}
          size="sm"
          aria-pressed={viewerThanked}
          disabled={pending}
          onClick={toggle}
        >
          <ThumbsUp aria-hidden="true" />
          {viewerThanked ? "Ви подякували" : "Подякувати"}
        </Button>
      ) : null}
      {total > 0 ? (
        <section
          aria-label="Подякували"
          className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border pt-2 text-xs text-muted-foreground"
        >
          <AvatarGroup aria-hidden="true">
            {members.slice(0, SHOWN_AVATARS).map((member) => (
              <Avatar key={member.id} size="sm">
                {member.avatarUrl ? (
                  <AvatarImage src={member.avatarUrl} alt="" />
                ) : null}
                <AvatarFallback>
                  {forumInitials(forumMemberName(member))}
                </AvatarFallback>
              </Avatar>
            ))}
            {total > SHOWN_AVATARS ? (
              <AvatarGroupCount>+{total - SHOWN_AVATARS}</AvatarGroupCount>
            ) : null}
          </AvatarGroup>
          <p className="min-w-0">
            Подякували:{" "}
            {members.map((member, index) => (
              <span key={member.id}>
                {index ? ", " : ""}
                <Link
                  href={`/profile/${member.username}`}
                  className="text-link hover:underline"
                >
                  {forumMemberName(member)}
                </Link>
              </span>
            ))}
          </p>
        </section>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
