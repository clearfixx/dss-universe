/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-files.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of counted file downloads and the list of who downloaded.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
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
import { ForumFileDownloadsService } from '../infrastructure/prisma-forum-file-downloads';
import { ForumMemberModel } from './forum-read-models.resolver';

@ObjectType('ForumFileDownloader')
class ForumFileDownloaderModel {
  @Field(() => ID) userId!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  member!: ForumMemberModel | null;
  @Field(() => Int) count!: number;
  @Field(() => GraphQLISODateTime) lastAt!: Date;
}

@ObjectType('ForumFileDownloaderList')
class ForumFileDownloaderListModel {
  @Field(() => Int) total!: number;
  @Field(() => [ForumFileDownloaderModel]) items!: ForumFileDownloaderModel[];
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumFilesResolver {
  constructor(
    private readonly files: ForumFileDownloadsService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Mutation(() => String, {
    description: 'Counts the download and returns a short-lived file link.',
  })
  downloadForumFile(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ) {
    return this.execute(this.files.download(actor.id, postId, mediaId));
  }

  @Query(() => ForumFileDownloaderListModel, {
    description: 'For the file owner and administrators.',
  })
  async forumFileDownloaders(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('mediaId', { type: () => ID }) mediaId: string,
  ) {
    const result = await this.execute(
      this.files.downloaders(actor.id, postId, mediaId),
    );
    const cards = new Map(
      (await this.members.cards(result.items.map((item) => item.userId))).map(
        (card) => [card.id, card],
      ),
    );
    return {
      total: result.total,
      items: result.items.map((item) => ({
        ...item,
        member: cards.get(item.userId) ?? null,
      })),
    };
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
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
