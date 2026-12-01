/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-bookmarks.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of the member's private forum bookmarks.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import {
  FORUM_MEMBER_CARDS,
  type ForumMemberCardReader,
} from '../contracts/forum-member-cards.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumBookmarksService } from '../infrastructure/prisma-forum-bookmarks';
import { ForumMemberModel } from './forum-read-models.resolver';

@ObjectType('ForumBookmark')
class BookmarkedPostModel {
  @Field(() => ID) postId!: string;
  @Field(() => Int) postNumber!: number;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field() forumTitle!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  author!: ForumMemberModel | null;
  @Field(() => String, {
    nullable: true,
    description: 'Null for hidden blocks and text hidden by reports.',
  })
  excerpt!: string | null;
  @Field(() => GraphQLISODateTime) savedAt!: Date;
}

@ObjectType('ForumBookmarkPage')
class BookmarkedPostPageModel {
  @Field(() => Int) total!: number;
  @Field(() => [BookmarkedPostModel]) items!: BookmarkedPostModel[];
}

const MAX_PAGE = 50;

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumBookmarksResolver {
  constructor(
    private readonly bookmarks: ForumBookmarksService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Mutation(() => Boolean, {
    description: 'Returns whether the post is saved afterwards.',
  })
  setForumPostBookmark(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('saved') saved: boolean,
  ) {
    return this.execute(this.bookmarks.set(actor.id, postId, saved));
  }

  @Query(() => BookmarkedPostPageModel)
  async myForumBookmarks(
    @AuthUser() actor: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    const result = await this.execute(
      this.bookmarks.list(
        actor.id,
        page,
        Math.min(MAX_PAGE, Math.max(1, limit)),
      ),
    );
    const cards = new Map(
      (
        await this.members.cards([
          ...new Set(result.items.map((item) => item.authorId)),
        ])
      ).map((card) => [card.id, card]),
    );
    return {
      total: result.total,
      items: result.items.map(({ authorId, ...item }) => ({
        ...item,
        author: cards.get(authorId) ?? null,
      })),
    };
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (error) {
      if (!(error instanceof ForumCommandError)) throw error;
      switch (error.code) {
        case 'ACCESS_DENIED':
          throw new ForbiddenException(error.message);
        case 'NOT_FOUND':
          throw new NotFoundException(error.message);
        case 'CONFLICT':
          throw new ConflictException(error.message);
        default:
          throw new BadRequestException(error.message);
      }
    }
  }
}
