/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-admin-user-audit.reader.ts
 *
 * 🎯 Purpose:
 * Reads the audit records written for one account (admin-only view).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';

import { PrismaService } from '@api/core/database';

@Injectable()
export class PrismaAdminUserAuditReader {
  constructor(private readonly prisma: PrismaService) {}

  async page(userId: string, page: number, limit: number) {
    const where = { targetType: 'User', targetId: userId };
    const [total, items] = await this.prisma.$transaction([
      this.prisma.auditRecord.count({ where }),
      this.prisma.auditRecord.findMany({
        where,
        orderBy: { occurredAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
        select: {
          id: true,
          action: true,
          actorId: true,
          reason: true,
          metadata: true,
          occurredAt: true,
        },
      }),
    ]);
    return { total, items };
  }
}
