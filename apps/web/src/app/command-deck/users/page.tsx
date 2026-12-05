/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/users/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Користувачі (`?page=`): accounts list with bans and
 * read-only sanctions.
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access; the API also
 * requires users.read for the list.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { loadAccountBanRules } from "@/features/forum/forum-data";
import { loadAdminUsers } from "@/features/command-deck/command-deck-data";
import {
  UsersAdminList,
  type AdminUserView,
} from "@/features/command-deck/users-admin-list";

export const metadata: Metadata = { title: "Користувачі | Command Deck" };

type Props = { searchParams: Promise<{ page?: string }> };

const dateFormatter = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium" });
const dateTimeFormatter = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "medium",
  timeStyle: "short",
});

export default async function AdminUsersPage({ searchParams }: Props) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const query = await searchParams;
  const page = Math.max(1, Number.parseInt(query.page ?? "1", 10) || 1);
  const [list, rules] = await Promise.all([
    loadAdminUsers(page),
    loadAccountBanRules(),
  ]);
  const pages = Math.max(1, list.totalPages);

  const users: AdminUserView[] = list.items.map((user) => ({
    id: user.id,
    username: user.username,
    displayName: user.displayName ?? null,
    avatarUrl: user.avatarUrl ?? null,
    registeredLabel: dateFormatter.format(new Date(user.createdAt)),
    lastVisitLabel: user.lastSeenAt
      ? dateTimeFormatter.format(new Date(user.lastSeenAt))
      : "—",
    isOnline: user.isOnline,
    roles: user.roles,
    ipAddress: user.lastSession?.ipAddress ?? null,
    userAgent: user.lastSession?.userAgent ?? null,
  }));

  return (
    <CommandDeckFrame
      breadcrumbs={[
        { href: "/command-deck", label: "Command Deck" },
        { label: "Користувачі" },
      ]}
    >
      <h1 className="text-2xl font-bold">Користувачі ({list.total})</h1>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">
        Облікові записи, групи та останні сеанси.
      </p>
      <UsersAdminList
        users={users}
        rules={(rules ?? []).map((rule) => ({
          id: rule.id,
          code: rule.code,
          text: rule.text,
        }))}
      />
      {pages > 1 ? (
        <p className="mt-4 flex gap-3 text-sm">
          {page > 1 ? (
            <Link href={`/command-deck/users?page=${page - 1}`} className="text-link">
              ← Назад
            </Link>
          ) : null}
          <span className="text-muted-foreground">
            {page} з {pages}
          </span>
          {page < pages ? (
            <Link href={`/command-deck/users?page=${page + 1}`} className="text-link">
              Далі →
            </Link>
          ) : null}
        </p>
      ) : null}
    </CommandDeckFrame>
  );
}
