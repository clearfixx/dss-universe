/**
 * ===============================================================
 * DSS Universe
 * Module: Shared Comments persistence
 * Purpose: Rechecks mention, comment and target access for inbox recipients.
 * Boundary: InteractionTargets remains the owner of content authorization.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { CommentMentionVisibility } from '../../contracts/comment-mention-visibility.contract';
import { InteractionTargetsService } from '../../application/services/interaction-targets.service';

@Injectable()
export class CommentMentionVisibilityService implements CommentMentionVisibility {
  constructor(
    private readonly prisma: PrismaService,
    private readonly targets: InteractionTargetsService,
  ) {}

  async visibleMentions(
    viewerId: string,
    mentionIds: readonly string[],
  ): Promise<ReadonlySet<string>> {
    if (!mentionIds.length) return new Set();
    const mentions = await this.prisma.mention.findMany({
      where: {
        id: { in: [...new Set(mentionIds)] },
        recipientId: viewerId,
        retractedAt: null,
        comment: { deletedAt: null },
      },
      select: { id: true, interactionTargetId: true },
    });
    const targetIds = [
      ...new Set(mentions.map((row) => row.interactionTargetId)),
    ];
    const verdicts = await Promise.all(
      targetIds.map(async (id) => {
        try {
          return [
            id,
            (
              await this.targets.authorize(
                id,
                { kind: 'AUTHENTICATED', subjectId: viewerId },
                'READ',
              )
            ).allowed,
          ] as const;
        } catch {
          return [id, false] as const;
        }
      }),
    );
    const allowedTargets = new Set(
      verdicts.filter(([, allowed]) => allowed).map(([id]) => id),
    );
    return new Set(
      mentions
        .filter((row) => allowedTargets.has(row.interactionTargetId))
        .map((row) => row.id),
    );
  }
}
