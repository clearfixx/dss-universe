"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/users-admin-list.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Користувачі: table of accounts with online dot, group, last
 * session, and icon-only actions (edit → account page, ban, read-only).
 *
 * ⚠️ Important:
 * Dates arrive pre-formatted from the server so SSR and the client match.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Pencil } from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { TooltipProvider } from "@/components/ui/tooltip";

import {
  IconAction,
  OnlineDot,
  UserSanctionActions,
  type AccountBanRuleView,
} from "./user-admin-controls";

export type AdminUserView = Readonly<{
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  registeredLabel: string;
  lastVisitLabel: string;
  isOnline: boolean;
  roles: readonly string[];
  ipAddress: string | null;
  userAgent: string | null;
}>;

export type { AccountBanRuleView };

function initials(user: AdminUserView): string {
  const source = user.displayName ?? user.username;
  return source.slice(0, 2).toUpperCase();
}

export function UsersAdminList({
  users,
  rules,
}: {
  users: readonly AdminUserView[];
  rules: readonly AccountBanRuleView[];
}) {
  if (users.length === 0) {
    return <p className="text-sm text-muted-foreground">Користувачів немає.</p>;
  }

  return (
    <TooltipProvider delayDuration={200}>
      <div className="overflow-x-auto rounded-card border border-border">
        <table className="w-full text-left text-sm">
          <thead className="bg-muted/40 text-xs text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">Аватар</th>
              <th scope="col" className="px-3 py-2 font-medium">Реєстрація</th>
              <th scope="col" className="px-3 py-2 font-medium">Останній візит</th>
              <th scope="col" className="px-3 py-2 font-medium">Група</th>
              <th scope="col" className="px-3 py-2 font-medium">Статус</th>
              <th scope="col" className="px-3 py-2 font-medium">IP та user agent</th>
              <th scope="col" className="px-3 py-2 text-right font-medium">Дії</th>
            </tr>
          </thead>
          <tbody>
            {users.map((user) => (
              <tr key={user.id} className="border-t border-border align-middle">
                <td className="px-3 py-2">
                  <div className="flex items-center gap-3">
                    <Avatar>
                      {user.avatarUrl ? (
                        <AvatarImage src={user.avatarUrl} alt="" />
                      ) : null}
                      <AvatarFallback>{initials(user)}</AvatarFallback>
                    </Avatar>
                    <div className="min-w-0">
                      <div className="truncate font-medium">
                        {user.displayName ?? user.username}
                      </div>
                      <div className="truncate text-xs text-muted-foreground">
                        @{user.username}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="px-3 py-2 whitespace-nowrap">{user.registeredLabel}</td>
                <td className="px-3 py-2 whitespace-nowrap">{user.lastVisitLabel}</td>
                <td className="px-3 py-2">
                  {user.roles.length ? user.roles.join(", ") : "—"}
                </td>
                <td className="px-3 py-2">
                  <OnlineDot online={user.isOnline} />
                </td>
                <td className="px-3 py-2 text-xs">
                  <div className="break-all">{user.ipAddress ?? "—"}</div>
                  <div className="max-w-64 truncate text-muted-foreground" title={user.userAgent ?? ""}>
                    {user.userAgent ?? "—"}
                  </div>
                </td>
                <td className="px-3 py-2">
                  <div className="flex items-center justify-end gap-1">
                    <IconAction
                      label="Редагувати"
                      href={`/command-deck/users/${user.id}`}
                    >
                      <Pencil className="size-4" aria-hidden />
                    </IconAction>
                    <UserSanctionActions
                      userId={user.id}
                      username={user.username}
                      rules={rules}
                    />
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </TooltipProvider>
  );
}
