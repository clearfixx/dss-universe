/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web UI
 * 📄 File: apps/web/src/components/ui/avatar-group.tsx
 *
 * 🎯 Purpose:
 * Shared compact avatar stack for member lists (Community Hub, Forum,
 * Newsroom, Personal Hub). Reuses the Avatar primitive; the layout comes
 * from the shared avatar recipe. Display only: no tab stops, no buttons.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ComponentProps } from "react";

import { avatarGroupSlots, avatarGroupVariants } from "@dss/design-system";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

export type AvatarGroupMember = {
  id: string;
  /** Full display name: used for the image alt text, the initials and the accessible label. */
  name: string;
  imageUrl?: string | null;
};

type Surface = "canvas" | "card" | "muted" | "overlay";
type Size = "sm" | "default" | "lg";

export type AvatarGroupProps = Omit<ComponentProps<"div">, "children" | "role"> & {
  members: readonly AvatarGroupMember[];
  /** Number of avatars shown before the +N indicator. Default 3. */
  max?: number;
  /** Colour of the 2px separator ring: the surface the group sits on. Default canvas. */
  surface?: Surface;
  size?: Size;
  /** Accessible name. Default: visible names, then +N when members are hidden. */
  label?: string;
};

/** Up to two initials from the first and last word; works for Cyrillic and Latin (code points, not UTF-16 units). */
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return "?";
  const pick = (word: string) => Array.from(word).find((char) => /\p{L}|\p{N}/u.test(char)) ?? "";
  const letters = words.length === 1 ? [pick(words[0])] : [pick(words[0]), pick(words[words.length - 1])];
  const result = letters.join("").toLocaleUpperCase();
  return result || "?";
}

/** +N up to 99; larger counts read "99+" so the indicator stays inside the circle. The accessible label keeps the exact number. */
export function overflowText(hidden: number): string {
  return hidden > 99 ? "99+" : `+${hidden}`;
}

/** Visible-avatar limit: default 3, non-finite values fall back to 3, otherwise floor with a minimum of 1. */
export function normalizeMax(max?: number): number {
  if (typeof max !== "number" || !Number.isFinite(max)) return 3;
  return Math.max(1, Math.floor(max));
}

function AvatarGroup({ members, max, surface = "canvas", size = "default", label, className, ...props }: AvatarGroupProps) {
  if (members.length === 0) return null;
  const visibleCount = normalizeMax(max);
  const visible = members.slice(0, visibleCount);
  const hidden = members.length - visible.length;
  const accessibleName = label ?? [...visible.map((member) => member.name), ...(hidden > 0 ? [`+${hidden}`] : [])].join(", ");

  return (
    <div
      {...props}
      role="img"
      aria-label={accessibleName}
      data-slot="avatar-stack"
      className={cn(avatarGroupVariants({ surface }), className)}
    >
      {visible.map((member) => (
        <Avatar key={member.id} size={size} aria-hidden="true">
          {member.imageUrl ? <AvatarImage src={member.imageUrl} alt="" /> : null}
          <AvatarFallback className={avatarGroupSlots.fallback}>{initialsOf(member.name)}</AvatarFallback>
        </Avatar>
      ))}
      {hidden > 0 ? (
        <span data-slot="avatar-group-count" aria-hidden="true" className={cn(avatarGroupSlots.count, avatarGroupSlots.size[size], "rounded-full")}>
          {overflowText(hidden)}
        </span>
      ) : null}
    </div>
  );
}

export { AvatarGroup };
