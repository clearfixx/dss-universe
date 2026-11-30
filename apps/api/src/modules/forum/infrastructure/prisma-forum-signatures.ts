/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-signatures.ts
 *
 * 🎯 Purpose:
 * Forum signatures: the member's text, the platform switch and the ban of
 * one member's signature (owner 2026-11-30).
 *
 * ⚠️ Important:
 * A switch turned off or an active ban only hides a signature; the text is
 * kept. Switching and banning are audited.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';

import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import {
  canBanSignature,
  normalizeSignature,
  type SignatureAuthority,
} from '../domain/forum-signature.rules';

const SETTINGS_ID = 'default';
const REASON_MAX = 500;

export type SignatureBan = { reason: string; expiresAt: Date | null };

const active = (now: Date) => ({
  revokedAt: null,
  OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
});

@Injectable()
export class ForumSignaturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
  ) {}

  /** Signatures are allowed until an administrator switches them off. */
  async enabled(): Promise<boolean> {
    const row = await this.prisma.forumSignatureSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: { enabled: true },
    });
    return row?.enabled ?? true;
  }

  async setEnabled(actorId: string, enabled: boolean): Promise<boolean> {
    const actor = await this.viewers.read(actorId, new Date());
    if (!actor.seesAllCategories) this.denied();
    await this.prisma.$transaction(async (tx) => {
      const data = { enabled, updatedById: actorId, updatedAt: new Date() };
      await tx.forumSignatureSettings.upsert({
        where: { id: SETTINGS_ID },
        create: { id: SETTINGS_ID, ...data },
        update: data,
      });
      await this.audit.append(tx, {
        action: 'forum.signatures_switched',
        actorType: 'USER',
        actorId,
        targetType: 'ForumSignatureSettings',
        targetId: SETTINGS_ID,
        metadata: { enabled },
      });
    });
    return enabled;
  }

  async own(userId: string, now = new Date()) {
    const [row, ban, enabled] = await Promise.all([
      this.prisma.forumSignature.findUnique({
        where: { userId },
        select: { text: true },
      }),
      this.ban(userId, now),
      this.enabled(),
    ]);
    return { text: row?.text ?? '', enabled, ban };
  }

  async save(userId: string, value: string, now = new Date()) {
    const text = normalizeSignature(value);
    if (!(await this.enabled())) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'Signatures are switched off.',
      );
    }
    if (await this.ban(userId, now)) {
      throw new ForumCommandError('ACCESS_DENIED', 'Your signature is banned.');
    }
    if (text) {
      await this.prisma.forumSignature.upsert({
        where: { userId },
        create: { userId, text },
        update: { text, updatedAt: now },
      });
    } else {
      await this.prisma.forumSignature.deleteMany({ where: { userId } });
    }
    return this.own(userId, now);
  }

  /** Signatures to show under posts, for these authors. */
  async visible(
    authorIds: readonly string[],
    now = new Date(),
  ): Promise<Map<string, string>> {
    if (authorIds.length === 0 || !(await this.enabled())) return new Map();
    const ids = [...authorIds];
    const [rows, bans] = await Promise.all([
      this.prisma.forumSignature.findMany({
        where: { userId: { in: ids } },
        select: { userId: true, text: true },
      }),
      this.prisma.forumSignatureBan.findMany({
        where: { userId: { in: ids }, ...active(now) },
        select: { userId: true },
      }),
    ]);
    const banned = new Set(bans.map(({ userId }) => userId));
    return new Map(
      rows
        .filter(({ userId }) => !banned.has(userId))
        .map(({ userId, text }) => [userId, text]),
    );
  }

  /** For the post menu: may the actor ban these authors, and are they banned? */
  async controls(
    actorId: string,
    authorIds: readonly string[],
    now = new Date(),
  ): Promise<Map<string, 'CAN_BAN' | 'BANNED'>> {
    const actor = await this.authority(actorId);
    if (!actor.administrator && !actor.supermoderator) return new Map();
    const bans = await this.prisma.forumSignatureBan.findMany({
      where: { userId: { in: [...authorIds] }, ...active(now) },
      select: { userId: true },
    });
    const banned = new Set(bans.map(({ userId }) => userId));
    const result = new Map<string, 'CAN_BAN' | 'BANNED'>();
    for (const id of authorIds) {
      if (canBanSignature(actor, await this.authority(id))) {
        result.set(id, banned.has(id) ? 'BANNED' : 'CAN_BAN');
      }
    }
    return result;
  }

  async banSignature(
    actorId: string,
    userId: string,
    reason: string,
    expiresAt: Date | null,
    now = new Date(),
  ): Promise<boolean> {
    await this.assertMayBan(actorId, userId);
    const text = reason.trim();
    if (text.length < 3 || text.length > REASON_MAX) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        `The reason has 3 to ${REASON_MAX} characters.`,
      );
    }
    if (expiresAt && expiresAt <= now) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'The ban must end in the future.',
      );
    }
    await this.prisma.$transaction(async (tx) => {
      // Serialises concurrent bans of one member.
      await tx.$queryRaw`SELECT "id" FROM "users" WHERE "id" = ${userId} FOR UPDATE`;
      const standing = await tx.forumSignatureBan.count({
        where: { userId, ...active(now) },
      });
      if (standing) {
        throw new ForumCommandError(
          'CONFLICT',
          'The signature is already banned.',
        );
      }
      const id = randomUUID();
      await tx.forumSignatureBan.create({
        data: {
          id,
          userId,
          reason: text,
          issuedById: actorId,
          issuedAt: now,
          expiresAt,
        },
      });
      await this.audit.append(tx, {
        action: 'forum.signature_banned',
        actorType: 'USER',
        actorId,
        targetType: 'User',
        targetId: userId,
        metadata: {
          banId: id,
          reason: text,
          until: expiresAt?.toISOString() ?? null,
        },
      });
    });
    return true;
  }

  async liftBan(
    actorId: string,
    userId: string,
    now = new Date(),
  ): Promise<boolean> {
    await this.assertMayBan(actorId, userId);
    await this.prisma.$transaction(async (tx) => {
      const lifted = await tx.forumSignatureBan.updateMany({
        where: { userId, ...active(now) },
        data: { revokedAt: now, revokedById: actorId },
      });
      if (lifted.count === 0) {
        throw new ForumCommandError('CONFLICT', 'No active signature ban.');
      }
      await this.audit.append(tx, {
        action: 'forum.signature_ban_lifted',
        actorType: 'USER',
        actorId,
        targetType: 'User',
        targetId: userId,
        metadata: {},
      });
    });
    return true;
  }

  private ban(userId: string, now: Date): Promise<SignatureBan | null> {
    return this.prisma.forumSignatureBan.findFirst({
      where: { userId, ...active(now) },
      orderBy: { issuedAt: 'desc' },
      select: { reason: true, expiresAt: true },
    });
  }

  private async authority(id: string): Promise<SignatureAuthority> {
    const facts = await this.viewers.read(id, new Date());
    return {
      id,
      administrator: facts.seesAllCategories,
      supermoderator: facts.moderatesAllCategories,
    };
  }

  private async assertMayBan(actorId: string, userId: string) {
    const [actor, target] = await Promise.all([
      this.authority(actorId),
      this.authority(userId),
    ]);
    if (!canBanSignature(actor, target)) this.denied();
    const exists = await this.prisma.user.count({ where: { id: userId } });
    if (!exists) {
      throw new ForumCommandError('NOT_FOUND', 'Member was not found.');
    }
  }

  private denied(): never {
    throw new ForumCommandError('ACCESS_DENIED', 'Insufficient permissions.');
  }
}
