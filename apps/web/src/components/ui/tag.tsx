import type { ComponentProps } from "react";
import { XIcon } from "lucide-react";

import { tagRemoveButton, tagVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";

type TagProps = ComponentProps<"span"> & { onRemove?: () => void; removeLabel?: string };

export function Tag({ className, children, onRemove, removeLabel, ...props }: TagProps) {
  return (
    <span data-slot="tag" className={cn(tagVariants(), className)} {...props}>
      <span className="truncate">{children}</span>
      {onRemove && <button type="button" aria-label={removeLabel ?? "Remove tag"} onClick={onRemove} className={tagRemoveButton}><XIcon aria-hidden="true" className="size-3" /></button>}
    </span>
  );
}
