"use client";

import { MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";

import { ShellNotificationsLink } from "./shell-notifications-link";

/**
 * Header icons with real counters only. The bell counts unread mention
 * notifications and opens them. Direct messages have no API yet, so that icon
 * stays disabled without a count.
 */
export function ShellHeaderActions({
  unreadNotifications,
}: {
  unreadNotifications: number;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon"
        disabled
        aria-label="Повідомлення: скоро"
      >
        <MessagesSquare aria-hidden="true" />
      </Button>
      <ShellNotificationsLink unread={unreadNotifications} />
    </div>
  );
}
