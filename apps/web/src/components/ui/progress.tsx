import type { ComponentProps } from "react";

import { feedbackSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

type ProgressProps = Omit<ComponentProps<"progress">, "max" | "value"> & { value?: number; max?: number };

export function Progress({ className, value, max = 100, ...props }: ProgressProps) {
  const limit = Number.isFinite(max) && max > 0 ? max : 100;
  const current = value === undefined || !Number.isFinite(value) ? undefined : Math.min(limit, Math.max(0, value));
  return <progress data-slot="progress" className={cn(feedbackSlots.progress, className)} max={limit} value={current} {...props} />;
}
