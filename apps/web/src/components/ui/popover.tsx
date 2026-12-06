"use client";

import type { ComponentProps } from "react";
import { Popover as Primitive } from "radix-ui";

import { cn } from "@/lib/utils";
import { useDesignScope } from "./design-scope";

export const Popover = Primitive.Root;
export const PopoverTrigger = Primitive.Trigger;
export const PopoverClose = Primitive.Close;
export const PopoverAnchor = Primitive.Anchor;

export function PopoverContent({ className, align = "start", sideOffset = 4, ...props }: ComponentProps<typeof Primitive.Content>) {
  const scope = useDesignScope();
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="popover-content"
        data-dss-design={scope}
        align={align}
        sideOffset={sideOffset}
        className={cn("z-(--dss-layer-overlay) w-72 max-w-[calc(100vw-2rem)] rounded-menu bg-popover p-4 text-sm text-popover-foreground shadow-md ring-1 ring-overlay-outline outline-none", className)}
        {...props}
      />
    </Primitive.Portal>
  );
}
