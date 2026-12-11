"use client";

import type { ComponentProps } from "react";
import { ContextMenu as Primitive } from "radix-ui";

import { menuSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";
import { useDesignScope } from "./design-scope";

/** Right-click or Shift+F10 menu. It must repeat actions that are also reachable without it. */
export const ContextMenu = Primitive.Root;
export const ContextMenuTrigger = Primitive.Trigger;

export function ContextMenuContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  const scope = useDesignScope();
  return (
    <Primitive.Portal>
      <Primitive.Content data-slot="context-menu-content" data-dss-design={scope} className={cn(menuSlots.contextContent, className)} {...props} />
    </Primitive.Portal>
  );
}

export function ContextMenuItem({ className, variant = "default", ...props }: ComponentProps<typeof Primitive.Item> & { variant?: "default" | "destructive" }) {
  return <Primitive.Item data-slot="context-menu-item" data-variant={variant} className={cn(menuSlots.item, className)} {...props} />;
}

export function ContextMenuLabel({ className, ...props }: ComponentProps<typeof Primitive.Label>) {
  return <Primitive.Label data-slot="context-menu-label" className={cn(menuSlots.label, className)} {...props} />;
}

export function ContextMenuSeparator({ className, ...props }: ComponentProps<typeof Primitive.Separator>) {
  return <Primitive.Separator data-slot="context-menu-separator" className={cn(menuSlots.separator, className)} {...props} />;
}
