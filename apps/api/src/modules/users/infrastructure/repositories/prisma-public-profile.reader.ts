/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users Persistence
 * 📄 File: apps/api/src/modules/users/infrastructure/repositories/prisma-public-profile.reader.ts
 *
 * 🎯 Purpose:
 * Reads allowlisted public display fields in a root-supplied persistence snapshot.
 *
 * 🧠 Responsibilities:
 * • batches distinct subject IDs without per-author queries;
 * • keeps private profile, credentials and access state outside display projections.
 *
 * 🏗️ Architecture:
 * Stateless infrastructure-only adapter; not a feature-facing Users facade.
 *
 * ⚠️ Important:
 * Display existence is not active-account eligibility or an authorization grant.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';

type PublicDisplayProfile = {
  id: string;
  username: string;
  displayName: string | null;
  avatarUrl: string | null;
  avatarMediaId: string | null;
};

@Injectable()
export class PrismaPublicProfileReader {
  async read(
    transaction: Prisma.TransactionClient,
    subjectIds: readonly string[],
  ): Promise<Map<string, PublicDisplayProfile>> {
    if (!subjectIds.length) return new Map();
    const rows = await transaction.user.findMany({
      where: { id: { in: [...new Set(subjectIds)] } },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        avatarMediaId: true,
      },
    });
    return new Map(rows.map((row) => [row.id, row]));
  }

  /**
   * Bounded search of ACTIVE members by username or display name (case-insensitive,
   * the term is matched literally). Returns id, username and display name only.
   */
  async searchActiveHandles(
    transaction: Prisma.TransactionClient,
    input: Readonly<{ term: string; skip: number; take: number }>,
  ): Promise<{
    items: { id: string; username: string; displayName: string | null }[];
    total: number;
  }> {
    // Prisma does not escape LIKE wildcards: escape them so the term is literal.
    const term = input.term.trim().replace(/[\\%_]/g, (char) => '\\' + char);
    const where: Prisma.UserWhereInput = {
      status: 'ACTIVE',
      ...(term
        ? {
            OR: [
              { username: { contains: term, mode: 'insensitive' } },
              { displayName: { contains: term, mode: 'insensitive' } },
            ],
          }
        : {}),
    };
    const [items, total] = await Promise.all([
      transaction.user.findMany({
        where,
        orderBy: [{ username: 'asc' }, { id: 'asc' }],
        skip: input.skip,
        take: input.take,
        select: { id: true, username: true, displayName: true },
      }),
      transaction.user.count({ where }),
    ]);
    return { items, total };
  }

  /** Named authors for the given ids, whatever their status (display of the current author). */
  async handlesByIds(
    transaction: Prisma.TransactionClient,
    ids: readonly string[],
  ): Promise<{ id: string; username: string; displayName: string | null }[]> {
    if (!ids.length) return [];
    return transaction.user.findMany({
      where: { id: { in: [...new Set(ids)] } },
      select: { id: true, username: true, displayName: true },
    });
  }
}
