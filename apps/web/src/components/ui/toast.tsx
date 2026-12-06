"use client";

import type { ReactNode } from "react";
import { XIcon } from "lucide-react";

import { toastSlots } from "@dss/design-system";

import { cn } from "@/lib/utils";

export function Toast({ children, onDismiss, dismissLabel, tone = "default" }: {
  children: ReactNode;
  onDismiss: () => void;
  dismissLabel: string;
  tone?: "default" | "success" | "warning" | "destructive";
}) {
  return (
    <div data-slot="toast" data-tone={tone} className={toastSlots.root}>
      <div role={tone === "destructive" ? "alert" : "status"} className={cn(toastSlots.message, toastSlots.tone[tone])}>{children}</div>
      <button type="button" aria-label={dismissLabel} onClick={onDismiss} className={toastSlots.dismiss}><XIcon aria-hidden="true" className="size-4" /></button>
    </div>
  );
}
