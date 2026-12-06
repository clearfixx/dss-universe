"use client";

import type { ComponentProps } from "react";
import { AlertDialog as Primitive } from "radix-ui";

import { surfaceVariants } from "@dss/design-system";

import { cn } from "@/lib/utils";
import { useDesignScope } from "./design-scope";

export const AlertDialog = Primitive.Root;
export const AlertDialogTrigger = Primitive.Trigger;
export const AlertDialogCancel = Primitive.Cancel;
export const AlertDialogAction = Primitive.Action;

export function AlertDialogContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  const scope = useDesignScope();
  return (
    <Primitive.Portal>
      <Primitive.Overlay data-slot="alert-dialog-overlay" data-dss-design={scope} className="fixed inset-0 z-(--dss-layer-overlay) bg-black/10 supports-backdrop-filter:backdrop-blur-xs" />
      <Primitive.Content
        data-slot="alert-dialog-content"
        data-dss-design={scope}
        className={cn(surfaceVariants({ level: "modal" }), "fixed top-1/2 left-1/2 z-(--dss-layer-overlay) grid w-full max-w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 p-4 text-sm outline-none sm:max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto", className)}
        {...props}
      />
    </Primitive.Portal>
  );
}

export function AlertDialogTitle({ className, ...props }: ComponentProps<typeof Primitive.Title>) {
  return <Primitive.Title className={cn("font-heading text-base font-medium", className)} {...props} />;
}

export function AlertDialogDescription({ className, ...props }: ComponentProps<typeof Primitive.Description>) {
  return <Primitive.Description className={cn("text-sm text-muted-foreground", className)} {...props} />;
}
