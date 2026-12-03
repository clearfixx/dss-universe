/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-admin-user-sessions.reader.ts
 *
 * 🎯 Purpose:
 * Reads the most recent login session per user for the Command Deck users
 * list (IP address and user agent only).
 *
 * ⚠️ Important:
 * Admin-only read model. Never expose these fields through public profiles.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';

import { PrismaService } from '@api/core/database';

export type AdminUserLastSession = Readonly<{
  ipAddress: string | null;
  userAgent: string | null;
}>;

@Injectable()
export class PrismaAdminUserSessionsReader {
  constructor(private readonly prisma: PrismaService) {}

  /** Newest session per user; users without sessions are absent. */
  async latestByUserIds(
    userIds: string[],
  ): Promise<Map<string, AdminUserLastSession>> {
    if (userIds.length === 0) return new Map();

    const rows = await this.prisma.session.findMany({
      where: { userId: { in: userIds } },
      orderBy: { createdAt: 'desc' },
      distinct: ['userId'],
      select: { userId: true, ipAddress: true, userAgent: true },
    });

    return new Map(
      rows.map((row) => [
        row.userId,
        { ipAddress: row.ipAddress, userAgent: row.userAgent },
      ]),
    );
  }
}
