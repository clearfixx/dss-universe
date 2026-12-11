"use client";

import { MessagesSquare } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

import { ShellNotificationsLink } from "./shell-notifications-link";

/** Header entry points for private conversations and the unified inbox. */
export function ShellHeaderActions({
  unreadNotifications,
}: {
  unreadNotifications: number;
}) {
  return (
    <div className="flex items-center gap-1">
      <Button asChild variant="ghost" size="icon">
        <Link href="/messages" aria-label="Приватні повідомлення">
          <MessagesSquare aria-hidden="true" />
        </Link>
      </Button>
      <ShellNotificationsLink unread={unreadNotifications} />
    </div>
  );
}
