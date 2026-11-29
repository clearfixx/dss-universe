/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Shell
 * 📄 File: apps/web/src/components/shell/shell-notifications-link.tsx
 *
 * 🎯 Purpose:
 * The header bell with the number of unread notifications.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Bell } from "lucide-react";
import Link from "next/link";

import { Button } from "@/components/ui/button";

export function ShellNotificationsLink({ unread }: { unread: number }) {
  return (
    <Button asChild variant="ghost" size="icon" className="relative">
      <Link
        href="/notifications"
        aria-label={
          unread ? `Сповіщення, непрочитаних: ${unread}` : "Сповіщення"
        }
      >
        <Bell aria-hidden="true" />
        {unread ? (
          <span
            aria-hidden="true"
            className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-violet-600 px-1 text-[10px] leading-none font-bold text-white"
          >
            {unread > 99 ? "99+" : unread}
          </span>
        ) : null}
      </Link>
    </Button>
  );
}
