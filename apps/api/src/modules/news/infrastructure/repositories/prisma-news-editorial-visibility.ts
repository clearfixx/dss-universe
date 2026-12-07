/**
 * ===============================================================
 * DSS Universe
 * Module: News editorial persistence
 * Purpose: Rechecks author or reviewer access for decision notifications.
 * Boundary: Uses News decisions and the central permission profile.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PermissionsService } from '@api/core/authorization';
import { PrismaService } from '@api/core/database';
import type { NewsEditorialVisibility } from '../../contracts/news-editorial-visibility.contract';

@Injectable()
export class PrismaNewsEditorialVisibility implements NewsEditorialVisibility {
  constructor(
    private readonly prisma: PrismaService,
    private readonly permissions: PermissionsService,
  ) {}

  async visibleDecisions(
    viewerId: string,
    decisionIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (!decisionIds.length) return new Set();
    const rows = await this.prisma.newsEditorialDecision.findMany({
      where: { id: { in: [...new Set(decisionIds)] } },
      select: {
        id: true,
        action: true,
        article: { select: { authorId: true } },
      },
    });
    const needsReviewerAccess = rows.some((row) => row.action === 'SUBMITTED');
    const profile = needsReviewerAccess
      ? await this.permissions.getAccessProfileByUserId(viewerId)
      : null;
    const canReview =
      profile?.permissions.some(
        (key) => key === 'news.review' || key === 'news.publish',
      ) ?? false;
    return new Set(
      rows
        .filter((row) =>
          row.action === 'SUBMITTED'
            ? canReview
            : row.article.authorId === viewerId,
        )
        .map((row) => row.id),
    );
  }
}
