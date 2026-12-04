/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-thanks.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL command of «Подякувати»; the list is a field of the post.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import { Args, ID, Mutation, Resolver } from '@nestjs/graphql';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumThanksService } from '../infrastructure/prisma-forum-thanks';

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumThanksResolver {
  constructor(private readonly thanks: ForumThanksService) {}

  @Mutation(() => Boolean, {
    description: 'Returns whether the viewer thanks the post afterwards.',
  })
  async setForumPostThanks(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('thanked') thanked: boolean,
  ): Promise<boolean> {
    try {
      return await this.thanks.set(actor.id, postId, thanked);
    } catch (error) {
      if (!(error instanceof ForumCommandError)) throw error;
      if (error.code === 'ACCESS_DENIED') {
        throw new ForbiddenException(error.message);
      }
      if (error.code === 'NOT_FOUND') {
        throw new NotFoundException(error.message);
      }
      throw new BadRequestException(error.message);
    }
  }
}
