"use client";

import type { ReactNode } from "react";
import { XIcon } from "lucide-react";

import { cn } from "@/lib/utils";

export function Toast({ children, onDismiss, dismissLabel, tone = "default" }: {
  children: ReactNode;
  onDismiss: () => void;
  dismissLabel: string;
  tone?: "default" | "success" | "warning" | "destructive";
}) {
  return (
    <div data-slot="toast" data-tone={tone} className="flex items-start gap-3 rounded-card bg-popover p-3 text-sm text-popover-foreground ring-1 ring-overlay-outline">
      <div role={tone === "destructive" ? "alert" : "status"} className={cn("min-w-0 flex-1", tone === "success" && "text-success", tone === "warning" && "text-warning", tone === "destructive" && "text-destructive")}>{children}</div>
      <button type="button" aria-label={dismissLabel} onClick={onDismiss} className="shrink-0 rounded-md p-1 text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-ring"><XIcon aria-hidden="true" className="size-4" /></button>
    </div>
  );
}
