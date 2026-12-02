/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: IAM
 * 📄 File: apps/api/src/modules/iam/infrastructure/repositories/prisma-user-role-audit.writer.ts
 *
 * 🎯 Purpose:
 * Writes the audit record of a role granted to or revoked from a user.
 *
 * ⚠️ Important:
 * Written after the role change succeeds, in its own transaction, so it is
 * not atomic with the change itself.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';

@Injectable()
export class PrismaUserRoleAuditWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
  ) {}

  async record(input: {
    action: 'iam.user-role.granted' | 'iam.user-role.revoked';
    actorId: string;
    userId: string;
    roleId: string;
  }): Promise<void> {
    await this.prisma.$transaction((transaction) =>
      this.audit.append(transaction, {
        action: input.action,
        actorType: 'USER',
        actorId: input.actorId,
        targetType: 'User',
        targetId: input.userId,
        metadata: { roleId: input.roleId },
      }),
    );
  }
}
