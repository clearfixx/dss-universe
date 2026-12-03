/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-admin-user-writer.ts
 *
 * 🎯 Purpose:
 * Writes an administrator's edit of an account (profile fields and the
 * ACTIVE / DEACTIVATED status) together with its audit record, atomically.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ConflictException, Injectable } from '@nestjs/common';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';

export type AdminUserProfilePatch = Partial<{
  username: string;
  displayName: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  technologies: string[];
  interests: string[];
}>;

export type AdminUserWrite = {
  actorId: string;
  userId: string;
  profile: AdminUserProfilePatch;
  status?: 'ACTIVE' | 'DEACTIVATED';
  /** Field-by-field before/after values, stored in the audit record. */
  changes: Record<string, { from: unknown; to: unknown }>;
};

@Injectable()
export class PrismaAdminUserWriter {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
  ) {}

  async apply(write: AdminUserWrite): Promise<void> {
    await this.prisma.$transaction(async (transaction) => {
      if (write.profile.username !== undefined) {
        const taken = await transaction.user.findFirst({
          where: {
            username: write.profile.username,
            NOT: { id: write.userId },
          },
          select: { id: true },
        });
        if (taken) {
          throw new ConflictException('This username is already taken.');
        }
      }
      await transaction.user.update({
        where: { id: write.userId },
        data: {
          ...write.profile,
          ...(write.status
            ? {
                status: write.status,
                deactivatedAt:
                  write.status === 'DEACTIVATED' ? new Date() : null,
              }
            : {}),
        },
      });
      await this.audit.append(transaction, {
        action: 'admin.user.updated',
        actorType: 'USER',
        actorId: write.actorId,
        targetType: 'User',
        targetId: write.userId,
        metadata: { changes: write.changes as never },
      });
    });
  }
}
