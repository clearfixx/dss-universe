import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { PublicProfileSummaryReader } from '../../contracts/public-profile-summary-reader.contract';

@Injectable()
export class PrismaPublicProfileSummaryReader implements PublicProfileSummaryReader {
  constructor(private readonly prisma: PrismaService) {}

  async read(subjectIds: readonly string[]) {
    if (subjectIds.length === 0) return [];
    return this.prisma.user.findMany({
      where: { id: { in: [...new Set(subjectIds)] } },
      select: {
        id: true,
        username: true,
        displayName: true,
        avatarUrl: true,
        avatarMediaId: true,
      },
      orderBy: { id: 'asc' },
    });
  }
}
