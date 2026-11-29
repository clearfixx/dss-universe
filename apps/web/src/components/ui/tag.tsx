import type { ComponentProps } from "react";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";

type TagProps = ComponentProps<"span"> & { onRemove?: () => void; removeLabel?: string };

export function Tag({ className, children, onRemove, removeLabel, ...props }: TagProps) {
  return (
    <span data-slot="tag" className={cn("inline-flex max-w-full items-center gap-1 rounded-badge bg-secondary px-2 py-1 text-xs text-secondary-foreground", className)} {...props}>
      <span className="truncate">{children}</span>
      {onRemove && <button type="button" aria-label={removeLabel ?? "Remove tag"} onClick={onRemove} className="shrink-0 rounded-sm p-1 hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><XIcon aria-hidden="true" className="size-3" /></button>}
    </span>
  );
}
