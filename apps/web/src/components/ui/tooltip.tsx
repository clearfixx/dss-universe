"use client";

import type { ComponentProps } from "react";
import { Tooltip as Primitive } from "radix-ui";

import { cn } from "@/lib/utils";
import { useDesignScope } from "./design-scope";

export const TooltipProvider = Primitive.Provider;
export const Tooltip = Primitive.Root;
export const TooltipTrigger = Primitive.Trigger;

export function TooltipContent({ className, sideOffset = 7, children, ...props }: ComponentProps<typeof Primitive.Content>) {
  const scope = useDesignScope();
  return (
    <Primitive.Portal>
      <Primitive.Content
        data-slot="tooltip-content"
        data-dss-design={scope}
        sideOffset={sideOffset}
        className={cn("z-(--dss-layer-overlay) max-w-64 rounded-menu bg-popover px-3 py-2 text-xs text-popover-foreground shadow-md ring-1 ring-overlay-outline", className)}
        {...props}
      >
        {children}
        <Primitive.Arrow width={12} height={6} className="fill-popover" />
      </Primitive.Content>
    </Primitive.Portal>
  );
}
