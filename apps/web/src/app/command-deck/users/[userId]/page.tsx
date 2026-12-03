/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/app/command-deck/users/[userId]/page.tsx
 *
 * 🎯 Purpose:
 * Command Deck › Користувачі › обліковий запис: all account data with the
 * editable fields, security (email, password, sessions), roles, sanctions and
 * gamification.
 *
 * ⚠️ Important:
 * Admin area: 404 unless IAM grants Command Deck access. The API checks
 * users.accounts.manage on every change. The password hash is never loaded.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { CommandDeckFrame } from "@/components/command-deck/command-deck-frame";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { loadAccountBanRules } from "@/features/forum/forum-data";
import {
  loadActiveAccountBanId,
  loadAdminUser,
  loadAdminUserGamification,
  loadRoleCatalog,
  loadUserRoleIds,
} from "@/features/command-deck/command-deck-data";
import { UserAccountSecurity } from "@/features/command-deck/user-account-security";
import { UserEditForm } from "@/features/command-deck/user-edit-form";
import { UserGamificationPanel } from "@/features/command-deck/user-gamification-panel";

export const metadata: Metadata = { title: "Обліковий запис | Command Deck" };

type Props = { params: Promise<{ userId: string }> };

const dateFormatter = new Intl.DateTimeFormat("uk-UA", { dateStyle: "medium" });
const dateTimeFormatter = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "medium",
  timeStyle: "short",
});

function dateTime(value: string | null | undefined): string | null {
  return value ? dateTimeFormatter.format(new Date(value)) : null;
}

export default async function AdminUserEditPage({ params }: Props) {
  if (!(await loadAdminCommandDeckAccess())) notFound();
  const { userId } = await params;

  const user = await loadAdminUser(userId);
  if (!user) notFound();

  const [roles, currentRoleIds, rules, activeBanId, gamification] =
    await Promise.all([
      loadRoleCatalog(),
      loadUserRoleIds(userId),
      loadAccountBanRules(),
      user.status === "BANNED"
        ? loadActiveAccountBanId(userId)
        : Promise.resolve(null),
      loadAdminUserGamification(userId),
    ]);

  const lockedUntil = dateTime(user.loginLockedUntil);

  return (
    <CommandDeckFrame
      breadcrumbs={[
        { href: "/command-deck", label: "Command Deck" },
        { href: "/command-deck/users", label: "Користувачі" },
        { label: `@${user.username}` },
      ]}
    >
      <div className="space-y-8">
        <UserEditForm
          user={{
            id: user.id,
            username: user.username,
            displayName: user.displayName ?? null,
            avatarUrl: user.avatarUrl ?? null,
            bio: user.bio ?? null,
            location: user.location ?? null,
            website: user.website ?? null,
            technologies: user.technologies,
            interests: user.interests,
            status: user.status,
            isOnline: user.isOnline,
            registeredLabel: dateFormatter.format(new Date(user.createdAt)),
            lastVisitLabel: dateTime(user.lastSeenAt) ?? "—",
          }}
          roles={roles}
          currentRoleIds={currentRoleIds}
          rules={(rules ?? []).map((rule) => ({
            id: rule.id,
            code: rule.code,
            text: rule.text,
          }))}
          activeBanId={activeBanId}
        />

        <UserAccountSecurity
          account={{
            userId: user.id,
            email: user.email,
            emailVerifiedLabel: dateTime(user.emailVerifiedAt),
            loginFailedAttempts: user.loginFailedAttempts,
            loginLockedLabel: lockedUntil,
            deactivatedLabel: dateTime(user.deactivatedAt),
            twoFactorEnabled: user.twoFactorEnabled,
            followerCount: user.followerCount,
            followingCount: user.followingCount,
            authVersion: user.authVersion,
            updatedLabel: dateTime(user.updatedAt) ?? "—",
            sessions: user.activeSessions.map((session) => ({
              id: session.id,
              ipAddress: session.ipAddress ?? null,
              userAgent: session.userAgent ?? null,
              createdLabel: dateTime(session.createdAt) ?? "—",
              expiresLabel: dateTime(session.expiresAt) ?? "—",
            })),
          }}
        />

        <UserGamificationPanel
          data={{
            level: gamification.level,
            communityPoints: gamification.communityPoints,
            reputation: gamification.reputation,
            titles: gamification.titles.map((title) => ({
              grantId: title.grantId,
              name: title.name,
              color: title.color,
              badge: title.badge,
              grantedLabel: dateTime(title.grantedAt) ?? "—",
              selected: title.selected,
            })),
            achievements: gamification.achievements.map((award) => ({
              awardId: award.awardId,
              name: award.name,
              kind: award.kind,
              reason: award.reason,
              awardedLabel: dateTime(award.awardedAt) ?? "—",
              revoked: award.revoked,
            })),
          }}
        />
      </div>
    </CommandDeckFrame>
  );
}
