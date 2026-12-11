import { cva } from "class-variance-authority";

import { surfaceVariants } from "./surface";

/**
 * Feedback: Alert, EmptyState, ErrorState, Skeleton, LoadingState, Spinner,
 * Progress and Toast. Alert keeps its colour variants; the Toast shell is the
 * modal surface. Roles, `data-slot` and class merging stay in
 * apps/web/src/components/ui/feedback.tsx, progress.tsx and toast.tsx.
 */
export const alertVariants = cva("rounded-card border p-4 text-sm", {
  variants: {
    variant: {
      default: "border-border bg-card text-foreground",
      info: "border-brand-cyan/30 bg-brand-cyan/5 text-foreground",
      success: "border-success/30 bg-success/5 text-foreground",
      warning: "border-warning/30 bg-warning/5 text-foreground",
      destructive: "border-destructive/30 bg-destructive/5 text-foreground",
    },
  },
  defaultVariants: { variant: "default" },
});

export const feedbackSlots = {
  alertTitle: "font-medium",
  alertDescription: "mt-1 text-muted-foreground",
  emptyState:
    "flex flex-col items-center gap-3 rounded-card border border-dashed border-border p-6 text-center",
  emptyStateTitle: "font-heading text-base font-medium text-foreground",
  emptyStateDescription: "max-w-md text-sm text-muted-foreground",
  skeleton: "rounded-md bg-muted motion-safe:animate-pulse",
  loadingState: "space-y-3",
  spinner: "size-4 shrink-0 motion-safe:animate-spin",
  loader: "flex items-center gap-2 text-sm text-muted-foreground",
  alertWithIcon: "flex items-start gap-3",
  alertIcon: "mt-0.5 size-4 shrink-0",
  errorState: "flex flex-col items-start gap-3 rounded-card border border-border bg-card p-4 text-sm",
  progress:
    "block h-2 w-full overflow-hidden rounded-full bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary",
} as const;

export const toastSlots = {
  root: `${surfaceVariants({ level: "modal" })} flex items-start gap-3 p-3 text-sm`,
  message: "min-w-0 flex-1",
  tone: {
    default: "",
    success: "text-success-soft",
    warning: "text-warning-soft",
    destructive: "text-destructive-soft",
  },
  icon: "mt-0.5 size-4 shrink-0",
  dismiss: "shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring",
} as const;
