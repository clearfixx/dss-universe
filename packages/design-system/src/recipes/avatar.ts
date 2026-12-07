import { cva } from "class-variance-authority";

/**
 * Compact avatar stack: equal-size circles overlapping by 6px, separated by a 2px ring in the colour
 * of the parent surface (set through --dss-avatar-ring), initials and the +N indicator in Inter
 * 11px medium. No shadows, gradients or hover motion. The Avatar primitive itself stays in
 * apps/web/src/components/ui/avatar.tsx; this recipe only names the group layout.
 */
export const avatarGroupVariants = cva(
  "flex items-center -space-x-1.5 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-(--dss-avatar-ring) *:data-[slot=avatar-group-count]:ring-2 *:data-[slot=avatar-group-count]:ring-(--dss-avatar-ring)",
  {
    variants: {
      surface: {
        canvas: "[--dss-avatar-ring:var(--background)]",
        card: "[--dss-avatar-ring:var(--card)]",
        muted: "[--dss-avatar-ring:var(--muted)]",
        overlay: "[--dss-avatar-ring:var(--popover)]",
      },
    },
    defaultVariants: { surface: "canvas" },
  },
);

export const avatarGroupSlots = {
  fallback: "text-[11px] font-medium leading-none",
  count:
    "relative flex shrink-0 items-center justify-center rounded-full bg-muted text-[11px] font-medium leading-none text-muted-foreground tabular-nums",
  size: { sm: "size-6", default: "size-8", lg: "size-10" },
} as const;
