/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/application/services/admin-users.service.ts
 *
 * 🎯 Purpose:
 * Command Deck users: the list, the full account detail and the audited
 * profile / status edit.
 *
 * ⚠️ Important:
 * Unlike the members directory, online state here ignores member privacy:
 * administrators see the real presence. The caller must check the permission.
 * Password and email changes live in the composition layer (they need the
 * auth module). The password hash is never read or returned here.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  Injectable,
} from '@nestjs/common';

import type { PaginationOptions } from '@api/shared';

import {
  PrismaAdminUserAccountReader,
  type AdminUserAccountFacts,
} from '../../infrastructure/repositories/prisma-admin-user-account.reader';
import { PrismaAdminUserAuditReader } from '../../infrastructure/repositories/prisma-admin-user-audit.reader';
import {
  PrismaAdminUserWriter,
  type AdminUserProfilePatch,
} from '../../infrastructure/repositories/prisma-admin-user-writer';
import {
  PrismaAdminUserSessionsReader,
  type AdminUserLastSession,
} from '../../infrastructure/repositories/prisma-admin-user-sessions.reader';
import { UserPresenceService } from './user-presence.service';
import { UsersService } from './users.service';

export type UpdateAdminUserCommand = Readonly<{
  username?: string;
  displayName?: string | null;
  bio?: string | null;
  location?: string | null;
  website?: string | null;
  technologies?: readonly string[];
  interests?: readonly string[];
  status?: string;
}>;

export type AdminAuditRecord = Readonly<{
  id: string;
  action: string;
  actorId: string | null;
  reason: string | null;
  metadata: string | null;
  occurredAt: string;
}>;

const TEXT_FIELDS = ['displayName', 'bio', 'location', 'website'] as const;
const LIST_FIELDS = ['technologies', 'interests'] as const;
const DIRECT_STATUSES = ['ACTIVE', 'DEACTIVATED'] as const;
const USERNAME_PATTERN = /^[A-Za-z0-9_][A-Za-z0-9_.-]{2,31}$/;

function normalizeText(value: string | null | undefined): string | null {
  const trimmed = value?.trim() ?? '';
  return trimmed.length > 0 ? trimmed : null;
}

function normalizeList(values: readonly string[]): string[] {
  const cleaned = values.map((value) => value.trim()).filter(Boolean);
  return [...new Set(cleaned)];
}

export type AdminUserRow = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  lastSeenAt: string | null;
  isOnline: boolean;
  status: string;
  roles: string[];
  lastSession: AdminUserLastSession | null;
};

export type AdminUserDetail = AdminUserRow & {
  email: string;
  emailVerifiedAt: string | null;
  bio: string | null;
  location: string | null;
  website: string | null;
  coverUrl: string | null;
  technologies: string[];
  interests: string[];
  updatedAt: string;
  loginFailedAttempts: number;
  loginLockedUntil: string | null;
  deactivatedAt: string | null;
  authVersion: number;
  twoFactorEnabled: boolean;
  followerCount: number;
  followingCount: number;
  activeSessions: Array<{
    id: string;
    ipAddress: string | null;
    userAgent: string | null;
    createdAt: string;
    expiresAt: string;
  }>;
};

export type AdminUsersPage = {
  items: AdminUserRow[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

@Injectable()
export class AdminUsersService {
  constructor(
    private readonly users: UsersService,
    private readonly presence: UserPresenceService,
    private readonly sessions: PrismaAdminUserSessionsReader,
    private readonly accountReader: PrismaAdminUserAccountReader,
    private readonly writer: PrismaAdminUserWriter,
    private readonly audit: PrismaAdminUserAuditReader,
  ) {}

  /**
   * Profile fields, username, technologies, interests and the ACTIVE /
   * DEACTIVATED status. BANNED is reached and left only through the ban flow.
   */
  async update(
    actorId: string,
    userId: string,
    command: UpdateAdminUserCommand,
  ): Promise<AdminUserDetail> {
    const current = await this.users.getById(userId);
    const profile: AdminUserProfilePatch = {};
    const changes: Record<string, { from: unknown; to: unknown }> = {};

    if (command.username !== undefined) {
      const next = command.username.trim();
      if (!USERNAME_PATTERN.test(next)) {
        throw new BadRequestException(
          'Username: 3–32 Latin letters, digits, "_", "." or "-".',
        );
      }
      if (next !== current.username) {
        profile.username = next;
        changes.username = { from: current.username, to: next };
      }
    }

    for (const field of TEXT_FIELDS) {
      const incoming = command[field];
      if (incoming === undefined) continue;
      const next = normalizeText(incoming);
      if (next !== current[field]) {
        profile[field] = next;
        changes[field] = { from: current[field], to: next };
      }
    }

    for (const field of LIST_FIELDS) {
      const incoming = command[field];
      if (incoming === undefined) continue;
      const next = normalizeList(incoming);
      if (JSON.stringify(next) !== JSON.stringify(current[field])) {
        profile[field] = next;
        changes[field] = { from: current[field], to: next };
      }
    }

    let status: 'ACTIVE' | 'DEACTIVATED' | undefined;
    if (command.status !== undefined && command.status !== current.status) {
      if (current.status === 'BANNED' || current.status === 'DELETED') {
        throw new ConflictException(
          'A banned or deleted account is changed through the ban flow only.',
        );
      }
      const target = DIRECT_STATUSES.find((s) => s === command.status);
      if (!target) {
        throw new BadRequestException('Unsupported account status.');
      }
      status = target;
      changes.status = { from: current.status, to: target };
    }

    if (Object.keys(changes).length > 0) {
      await this.writer.apply({ actorId, userId, profile, status, changes });
    }
    return this.get(userId);
  }

  async auditLog(
    userId: string,
    pagination?: PaginationOptions,
  ): Promise<{
    items: AdminAuditRecord[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }> {
    const page = Math.max(1, pagination?.page ?? 1);
    const limit = Math.min(100, Math.max(1, pagination?.limit ?? 20));
    const result = await this.audit.page(userId, page, limit);
    return {
      items: result.items.map((record) => ({
        id: record.id,
        action: record.action,
        actorId: record.actorId,
        reason: record.reason,
        metadata: record.metadata ? JSON.stringify(record.metadata) : null,
        occurredAt: record.occurredAt.toISOString(),
      })),
      total: result.total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(result.total / limit)),
    };
  }

  /** One account with everything the Command Deck edit page shows. */
  async get(userId: string): Promise<AdminUserDetail> {
    const user = await this.users.getById(userId);
    const [online, roles, sessions, facts] = await Promise.all([
      this.presence.onlineFor([userId]),
      this.users.roleNamesByUserIds([userId]),
      this.sessions.latestByUserIds([userId]),
      this.accountReader.read(userId),
    ]);
    if (!facts) {
      throw new BadRequestException('User not found.');
    }
    return {
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      avatarUrl: user.avatarUrl,
      createdAt: user.createdAt,
      lastSeenAt: user.lastSeenAt,
      isOnline: online.get(user.id) ?? false,
      status: user.status,
      roles: [...(roles.get(user.id) ?? [])],
      lastSession: sessions.get(user.id) ?? null,
      loginFailedAttempts: facts.loginFailedAttempts,
      loginLockedUntil: facts.loginLockedUntil?.toISOString() ?? null,
      deactivatedAt: facts.deactivatedAt?.toISOString() ?? null,
      authVersion: facts.authVersion,
      twoFactorEnabled: facts.twoFactorEnabled,
      followerCount: facts.followerCount,
      followingCount: facts.followingCount,
      activeSessions: facts.activeSessions.map((session) => ({
        id: session.id,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
        createdAt: session.createdAt.toISOString(),
        expiresAt: session.expiresAt.toISOString(),
      })),
      email: user.email,
      emailVerifiedAt: user.emailVerifiedAt,
      bio: user.bio,
      location: user.location,
      website: user.website,
      coverUrl: user.coverUrl,
      technologies: [...user.technologies],
      interests: [...user.interests],
      updatedAt: user.updatedAt,
    };
  }

  async list(pagination?: PaginationOptions): Promise<AdminUsersPage> {
    const result = await this.users.list({ pagination, sort: 'NEWEST' });
    const userIds = result.items.map((user) => user.id);

    const [online, roles, sessions] = await Promise.all([
      this.presence.onlineFor(userIds),
      this.users.roleNamesByUserIds(userIds),
      this.sessions.latestByUserIds(userIds),
    ]);

    return {
      items: result.items.map((user) => ({
        id: user.id,
        username: user.username,
        displayName: user.displayName,
        avatarUrl: user.avatarUrl,
        createdAt: user.createdAt,
        lastSeenAt: user.lastSeenAt,
        isOnline: online.get(user.id) ?? false,
        status: user.status,
        roles: [...(roles.get(user.id) ?? [])],
        lastSession: sessions.get(user.id) ?? null,
      })),
      total: result.total,
      page: result.page,
      limit: result.limit,
      totalPages: result.totalPages,
    };
  }
}
