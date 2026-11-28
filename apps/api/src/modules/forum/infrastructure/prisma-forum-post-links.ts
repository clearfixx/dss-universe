/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-post-links.ts
 *
 * 🎯 Purpose:
 * Topic and number of forum posts (FORUM_POST_LINKS).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type {
  ForumPostLink,
  ForumPostLinksReader,
} from '../contracts/forum-post-links.contract';

@Injectable()
export class PrismaForumPostLinks implements ForumPostLinksReader {
  constructor(private readonly prisma: PrismaService) {}

  async links(
    postIds: readonly string[],
  ): Promise<ReadonlyMap<string, ForumPostLink>> {
    if (postIds.length === 0) return new Map();
    const rows = await this.prisma.forumPost.findMany({
      where: { id: { in: [...postIds] } },
      select: {
        id: true,
        number: true,
        topic: { select: { id: true, title: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          topicId: row.topic.id,
          topicTitle: row.topic.title,
          number: row.number,
        },
      ]),
    );
  }
}
