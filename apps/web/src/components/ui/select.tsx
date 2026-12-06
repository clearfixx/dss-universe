"use client";

import type { ComponentProps } from "react";
import { CheckIcon, ChevronDownIcon } from "lucide-react";
import { Select as Primitive } from "radix-ui";

import { cn } from "@/lib/utils";
import { useDesignScope } from "./design-scope";

export const Select = Primitive.Root;
export const SelectValue = Primitive.Value;

export function SelectTrigger({ className, children, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  return (
    <Primitive.Trigger data-slot="select-trigger" className={cn("flex h-9 min-w-0 items-center justify-between gap-2 rounded-md border border-input bg-field px-3 text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 aria-invalid:border-destructive", className)} {...props}>
      {children}
      <Primitive.Icon asChild><ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" /></Primitive.Icon>
    </Primitive.Trigger>
  );
}

export function SelectContent({ className, children, position = "popper", sideOffset = 6, ...props }: ComponentProps<typeof Primitive.Content>) {
  const scope = useDesignScope();
  return (
    <Primitive.Portal>
      <Primitive.Content data-slot="select-content" data-dss-design={scope} position={position} sideOffset={sideOffset} className={cn("z-(--dss-layer-overlay) max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-hidden rounded-menu bg-popover text-popover-foreground shadow-md ring-1 ring-overlay-outline", className)} {...props}>
        <Primitive.Viewport className="max-h-[inherit] overflow-y-auto p-2">{children}</Primitive.Viewport>
      </Primitive.Content>
    </Primitive.Portal>
  );
}

export function SelectItem({ className, children, ...props }: ComponentProps<typeof Primitive.Item>) {
  return (
    <Primitive.Item data-slot="select-item" className={cn("relative flex min-h-9 cursor-default items-center gap-2 rounded-md py-2 pr-9 pl-3 text-sm outline-none select-none data-highlighted:bg-menu-active data-highlighted:text-menu-active-foreground data-disabled:opacity-50", className)} {...props}>
      <Primitive.ItemText>{children}</Primitive.ItemText>
      <Primitive.ItemIndicator className="absolute right-3"><CheckIcon aria-hidden="true" className="size-4" /></Primitive.ItemIndicator>
    </Primitive.Item>
  );
}
