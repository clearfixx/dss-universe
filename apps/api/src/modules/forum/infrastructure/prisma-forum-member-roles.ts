/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-member-roles.ts
 *
 * 🎯 Purpose:
 * The sections a member moderates and the topics they curate, for the
 * profile page (owner 2026-12-03).
 *
 * ⚠️ Important:
 * Only sections and topics the viewer can see are named.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { ForumNode } from '../domain/types/forum-structure.type';
import { ForumStructureService } from './prisma-forum-structure';

const CURATED_LIMIT = 50;

export type ForumMemberRoles = Readonly<{
  sections: ReadonlyArray<{
    id: string;
    title: string;
    /** A whole category rather than one forum. */
    category: boolean;
  }>;
  topics: ReadonlyArray<{ id: string; title: string }>;
}>;

@Injectable()
export class ForumMemberRolesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly structure: ForumStructureService,
  ) {}

  async roles(
    viewerId: string | null,
    memberId: string,
  ): Promise<ForumMemberRoles> {
    const tree = await this.structure.visibleTree(viewerId);
    const flatten = (nodes: ForumNode[]): ForumNode[] =>
      nodes.flatMap((node) => [node, ...flatten(node.subforums)]);
    const categories = new Map(tree.map((item) => [item.id, item.title]));
    const forums = new Map(
      tree
        .flatMap((item) => flatten(item.forums))
        .map((forum) => [forum.id, forum.title]),
    );
    const [assignments, topics] = await Promise.all([
      this.prisma.forumModeratorAssignment.findMany({
        where: { moderatorId: memberId, revokedAt: null },
        orderBy: [{ assignedAt: 'asc' }, { id: 'asc' }],
        select: { categoryId: true, forumId: true },
      }),
      this.prisma.forumTopic.findMany({
        where: {
          curatorId: memberId,
          mergedIntoTopicId: null,
          state: { in: ['OPEN', 'CLOSED'] },
          forumId: { in: [...forums.keys()] },
        },
        orderBy: [{ lastPostAt: 'desc' }, { id: 'asc' }],
        take: CURATED_LIMIT,
        select: { id: true, title: true },
      }),
    ]);
    const sections = assignments.flatMap(({ categoryId, forumId }) => {
      const id = forumId ?? categoryId;
      const title = forumId ? forums.get(forumId) : categories.get(categoryId);
      return title ? [{ id, title, category: forumId === null }] : [];
    });
    return { sections, topics };
  }
}
