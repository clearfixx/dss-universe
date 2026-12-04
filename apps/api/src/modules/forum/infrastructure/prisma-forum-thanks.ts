/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/prisma-forum-thanks.ts
 *
 * 🎯 Purpose:
 * «Подякувати» on a post (owner 2026-12-03).
 *
 * ⚠️ Important:
 * A thanks is not a vote: it changes neither rating, reputation nor
 * community points. Nobody thanks their own post; thanking again is a
 * no-op, and it can be taken back.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumTopicsService } from './prisma-forum-topics';

@Injectable()
export class ForumThanksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly topics: ForumTopicsService,
  ) {}

  async set(
    actorId: string,
    postId: string,
    thanked: boolean,
  ): Promise<boolean> {
    const post = await this.topics.readablePost(actorId, postId);
    if (!thanked) {
      await this.prisma.forumPostThanks.deleteMany({
        where: { postId, userId: actorId },
      });
      return false;
    }
    if (post.state !== 'VISIBLE' || post.documentJson === null) {
      throw new ForumCommandError('NOT_FOUND', 'Post was not found.');
    }
    if (post.authorId === actorId) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'You cannot thank your own post.',
      );
    }
    await this.prisma.forumPostThanks.createMany({
      data: { postId, userId: actorId },
      skipDuplicates: true,
    });
    return true;
  }
}
