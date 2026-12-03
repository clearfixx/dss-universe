import type { ComponentProps } from "react";

import { cn } from "@/lib/utils";

type ProgressProps = Omit<ComponentProps<"progress">, "max" | "value"> & { value?: number; max?: number };

export function Progress({ className, value, max = 100, ...props }: ProgressProps) {
  const limit = Number.isFinite(max) && max > 0 ? max : 100;
  const current = value === undefined || !Number.isFinite(value) ? undefined : Math.min(limit, Math.max(0, value));
  return <progress data-slot="progress" className={cn("block h-2 w-full overflow-hidden rounded-full bg-muted accent-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary", className)} max={limit} value={current} {...props} />;
}
