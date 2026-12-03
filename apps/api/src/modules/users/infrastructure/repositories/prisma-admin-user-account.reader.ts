/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-admin-user-account.reader.ts
 *
 * 🎯 Purpose:
 * Account facts for the Command Deck edit page that the public profile never
 * shows: login lock state, 2FA enabled, follower counts and active sessions.
 *
 * ⚠️ Important:
 * Admin-only read model. The password hash is never selected here.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';

import { PrismaService } from '@api/core/database';

export type AdminUserActiveSession = Readonly<{
  id: string;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: Date;
  expiresAt: Date;
}>;

export type AdminUserAccountFacts = Readonly<{
  loginFailedAttempts: number;
  loginLockedUntil: Date | null;
  deactivatedAt: Date | null;
  authVersion: number;
  twoFactorEnabled: boolean;
  followerCount: number;
  followingCount: number;
  activeSessions: AdminUserActiveSession[];
}>;

@Injectable()
export class PrismaAdminUserAccountReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(userId: string): Promise<AdminUserAccountFacts | null> {
    const now = new Date();
    const [user, followerCount, followingCount, sessions] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: {
          loginFailedAttempts: true,
          loginLockedUntil: true,
          deactivatedAt: true,
          authVersion: true,
          twoFactor: { select: { enabledAt: true } },
        },
      }),
      this.prisma.userFollow.count({
        where: { followingId: userId, deletedAt: null },
      }),
      this.prisma.userFollow.count({
        where: { followerId: userId, deletedAt: null },
      }),
      this.prisma.session.findMany({
        where: { userId, revokedAt: null, expiresAt: { gt: now } },
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          ipAddress: true,
          userAgent: true,
          createdAt: true,
          expiresAt: true,
        },
      }),
    ]);
    if (!user) return null;
    return {
      loginFailedAttempts: user.loginFailedAttempts,
      loginLockedUntil: user.loginLockedUntil,
      deactivatedAt: user.deactivatedAt,
      authVersion: user.authVersion,
      twoFactorEnabled: user.twoFactor?.enabledAt != null,
      followerCount,
      followingCount,
      activeSessions: sessions,
    };
  }
}
