import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { ReputationChangeVisibility } from '../../contracts/reputation-change-visibility.contract';

@Injectable()
export class PrismaReputationChangeVisibility implements ReputationChangeVisibility {
  constructor(private readonly prisma: PrismaService) {}

  async visibleEntries(
    recipientId: string,
    entryIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (!entryIds.length) return new Set();
    const rows = await this.prisma.reputationEntry.findMany({
      where: {
        id: { in: [...new Set(entryIds)] },
        recipientId,
        reversesEntryId: null,
        reversal: null,
      },
      select: { id: true },
    });
    return new Set(rows.map(({ id }) => id));
  }
}
