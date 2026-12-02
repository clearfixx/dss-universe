/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Composition · Admin user accounts
 * 📄 File: apps/api/src/composition/admin-user-accounts/admin-user-accounts.service.ts
 *
 * 🎯 Purpose:
 * Administrator actions that cross module lines: setting a new password and
 * changing an email (auth), and reading the gamification state of an account
 * (levels, community points, reputation, titles, achievements).
 *
 * ⚠️ Important:
 * The password is hashed here and never returned. Credential changes revoke
 * the account's sessions (auth behaviour). Each admin action also writes its
 * own audit record with the administrator as actor.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';
import {
  ACCOUNT_CREDENTIALS_REPOSITORY,
  PasswordHashService,
  type AccountCredentialsRepository,
} from '@api/modules/auth';
import {
  COMMUNITY_POINTS_BALANCE_READER,
  type CommunityPointsBalanceReader,
} from '@api/modules/community-points';
import {
  LEVEL_CURRENT_READER,
  type LevelCurrentReader,
} from '@api/modules/levels';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AdminUserGamification = {
  level: number;
  communityPoints: number;
  reputation: number;
  titles: {
    grantId: string;
    name: string;
    color: string;
    badge: string;
    grantedAt: string;
    selected: boolean;
  }[];
  achievements: {
    awardId: string;
    name: string;
    kind: string;
    reason: string;
    awardedAt: string;
    revoked: boolean;
  }[];
};

@Injectable()
export class AdminUserAccountsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    private readonly hasher: PasswordHashService,
    @Inject(ACCOUNT_CREDENTIALS_REPOSITORY)
    private readonly credentials: AccountCredentialsRepository,
    @Inject(LEVEL_CURRENT_READER)
    private readonly levels: LevelCurrentReader,
    @Inject(COMMUNITY_POINTS_BALANCE_READER)
    private readonly points: CommunityPointsBalanceReader,
  ) {}

  async setPassword(
    actorId: string,
    userId: string,
    password: string,
  ): Promise<void> {
    await this.requireActiveAccount(userId);
    const passwordHash = await this.hasher.hash(password);
    await this.credentials.changePasswordHash(userId, passwordHash);
    await this.recordAdminAction(actorId, userId, 'admin.user.password_reset');
  }

  async changeEmail(
    actorId: string,
    userId: string,
    email: string,
  ): Promise<void> {
    const next = email.trim().toLowerCase();
    if (!EMAIL_PATTERN.test(next)) {
      throw new BadRequestException('Invalid email address.');
    }
    const current = await this.requireActiveAccount(userId);
    if (current.email === next) return;

    const taken = await this.prisma.user.findFirst({
      where: { email: next, NOT: { id: userId } },
      select: { id: true },
    });
    if (taken) {
      throw new ConflictException('This email is already registered.');
    }

    await this.credentials.changeEmail(userId, next);
    await this.recordAdminAction(actorId, userId, 'admin.user.email_changed', {
      from: current.email,
      to: next,
    });
  }

  async gamification(userId: string): Promise<AdminUserGamification> {
    await this.requireAccount(userId);
    const [levelByUser, communityPoints, reputation, titleGrants, awards] =
      await Promise.all([
        this.levels.levelsFor([userId]),
        this.points.balance(userId),
        this.prisma.reputationEntry.aggregate({
          where: { recipientId: userId },
          _sum: { value: true },
        }),
        this.prisma.userTitleGrant.findMany({
          where: { userId, revokedAt: null },
          orderBy: { grantedAt: 'desc' },
          select: {
            id: true,
            grantedAt: true,
            title: { select: { name: true, color: true, badge: true } },
            selection: { select: { grantId: true } },
          },
        }),
        this.prisma.achievementAward.findMany({
          where: { userId },
          orderBy: { awardedAt: 'desc' },
          take: 100,
          select: {
            id: true,
            kind: true,
            reason: true,
            awardedAt: true,
            achievement: { select: { name: true } },
            revocation: { select: { id: true } },
          },
        }),
      ]);

    return {
      level: levelByUser.get(userId) ?? 1,
      communityPoints,
      reputation: reputation._sum.value ?? 0,
      titles: titleGrants.map((grant) => ({
        grantId: grant.id,
        name: grant.title.name,
        color: grant.title.color,
        badge: grant.title.badge,
        grantedAt: grant.grantedAt.toISOString(),
        selected: grant.selection !== null,
      })),
      achievements: awards.map((award) => ({
        awardId: award.id,
        name: award.achievement.name,
        kind: award.kind,
        reason: award.reason,
        awardedAt: award.awardedAt.toISOString(),
        revoked: award.revocation !== null,
      })),
    };
  }

  private async requireAccount(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, status: true },
    });
    if (!user) throw new NotFoundException('User not found.');
    return user;
  }

  private async requireActiveAccount(userId: string) {
    const user = await this.requireAccount(userId);
    if (user.status !== 'ACTIVE') {
      throw new ConflictException(
        'Credentials can be changed only for an active account.',
      );
    }
    return user;
  }

  private async recordAdminAction(
    actorId: string,
    userId: string,
    action: string,
    metadata?: Record<string, string>,
  ): Promise<void> {
    await this.prisma.$transaction((transaction) =>
      this.audit.append(transaction, {
        action,
        actorType: 'USER',
        actorId,
        targetType: 'User',
        targetId: userId,
        metadata,
      }),
    );
  }
}
