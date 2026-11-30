/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-community-pulse.repository.ts
 *
 * 🎯 Purpose:
 * Prisma persistence of the community block.
 *
 * ⚠️ Important:
 * The online record is raised in one statement, so concurrent visitors can
 * never lower it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

import { PrismaService } from '@api/core/database';

import type { Birthday } from '../../domain/community-pulse.rules';
import type {
  BirthdaySettings,
  CommunityPulseRepository,
  PresenceRecord,
  PulsePerson,
} from '../../domain/repositories/community-pulse.repository.interface';

const RECORD_ID = 'online';

const PERSON = {
  id: true,
  username: true,
  displayName: true,
  roles: { select: { role: { select: { name: true } } } },
} satisfies Prisma.UserSelect;

const person = (
  row: Prisma.UserGetPayload<{ select: typeof PERSON }>,
): PulsePerson => ({
  id: row.id,
  username: row.username,
  displayName: row.displayName,
  roles: row.roles.map(({ role }) => role.name),
});

@Injectable()
export class PrismaCommunityPulseRepository implements CommunityPulseRepository {
  constructor(private readonly prisma: PrismaService) {}

  async people(ids: readonly string[]): Promise<PulsePerson[]> {
    if (ids.length === 0) return [];
    const rows = await this.prisma.user.findMany({
      where: { id: { in: [...ids] }, status: 'ACTIVE' },
      select: PERSON,
    });
    return rows.map(person);
  }

  async newest(limit: number): Promise<PulsePerson[]> {
    const rows = await this.prisma.user.findMany({
      where: { status: 'ACTIVE' },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: PERSON,
    });
    return rows.map(person);
  }

  async celebrating(
    days: readonly Birthday[],
    limit: number,
  ): Promise<PulsePerson[]> {
    const rows = await this.prisma.user.findMany({
      where: {
        status: 'ACTIVE',
        showBirthday: true,
        OR: days.map(({ day, month }) => ({
          birthDay: day,
          birthMonth: month,
        })),
      },
      orderBy: [{ username: 'asc' }],
      take: limit,
      select: PERSON,
    });
    return rows.map(person);
  }

  async raiseRecord(count: number, at: Date): Promise<PresenceRecord | null> {
    if (count > 0) {
      await this.prisma.$executeRaw`
        INSERT INTO "presence_records" ("id", "count", "reachedAt")
        VALUES (${RECORD_ID}, ${count}, ${at})
        ON CONFLICT ("id") DO UPDATE
          SET "count" = EXCLUDED."count", "reachedAt" = EXCLUDED."reachedAt"
          WHERE "presence_records"."count" < EXCLUDED."count"`;
    }
    return this.prisma.presenceRecord.findUnique({
      where: { id: RECORD_ID },
      select: { count: true, reachedAt: true },
    });
  }

  async birthday(userId: string): Promise<BirthdaySettings> {
    const row = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { birthDay: true, birthMonth: true, showBirthday: true },
    });
    return {
      day: row.birthDay,
      month: row.birthMonth,
      visible: row.showBirthday,
    };
  }

  async saveBirthday(
    userId: string,
    { day, month, visible }: BirthdaySettings,
  ): Promise<void> {
    await this.prisma.user.update({
      where: { id: userId },
      data: { birthDay: day, birthMonth: month, showBirthday: visible },
    });
  }
}
