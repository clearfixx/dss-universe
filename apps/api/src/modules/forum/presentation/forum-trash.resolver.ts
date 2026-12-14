/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-trash.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL for deleted replies, the erased log, topic erasure and the trash
 * retention period.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import {
  FORUM_MEMBER_CARDS,
  type ForumMemberCardReader,
} from '../contracts/forum-member-cards.contract';
import { ForumTrashService } from '../infrastructure/prisma-forum-trash';
import { forumHttpError } from './forum-http-error';
import { ForumMemberModel } from './forum-read-models.resolver';

enum ForumPurgedKind {
  TOPIC = 'TOPIC',
  POST = 'POST',
}
registerEnumType(ForumPurgedKind, { name: 'ForumPurgedKind' });

@ObjectType('ForumTrashedPost')
class ForumTrashedPostModel {
  @Field(() => ID) postId!: string;
  @Field(() => Int) number!: number;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field(() => ID) forumId!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  author!: ForumMemberModel | null;
  @Field() excerpt!: string;
  @Field(() => GraphQLISODateTime, { nullable: true }) deletedAt!: Date | null;
  @Field(() => ForumMemberModel, { nullable: true })
  deletedBy!: ForumMemberModel | null;
  @Field(() => String, { nullable: true }) reason!: string | null;
}

@ObjectType('ForumTrashedPostPage')
class ForumTrashedPostPageModel {
  @Field(() => [ForumTrashedPostModel]) items!: ForumTrashedPostModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) limit!: number;
}

@ObjectType('ForumPurgedEntry', {
  description: 'What was erased, by whom and why. The content is gone.',
})
class ForumPurgedEntryModel {
  @Field(() => ForumPurgedKind) kind!: ForumPurgedKind;
  @Field(() => ID) id!: string;
  @Field(() => ID) topicId!: string;
  @Field(() => ID) forumId!: string;
  @Field(() => Int, { nullable: true }) postNumber!: number | null;
  @Field(() => GraphQLISODateTime) purgedAt!: Date;
  @Field(() => ForumMemberModel, { nullable: true })
  purgedBy!: ForumMemberModel | null;
  @Field(() => String, { nullable: true }) reason!: string | null;
}

@ObjectType('ForumPurgedPage')
class ForumPurgedPageModel {
  @Field(() => [ForumPurgedEntryModel]) items!: ForumPurgedEntryModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) limit!: number;
}

@ObjectType('ForumTrashRetention')
class ForumTrashRetentionModel {
  @Field(() => Int, { description: 'Days kept; 0 means forever.' })
  retentionDays!: number;
  @Field(() => GraphQLISODateTime, { nullable: true }) enabledAt!: Date | null;
  @Field({ description: 'The viewer is the platform owner.' })
  canManage!: boolean;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumTrashResolver {
  constructor(
    private readonly trash: ForumTrashService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Query(() => ForumTrashedPostPageModel, {
    description: 'Deleted replies of the sections the viewer moderates.',
  })
  async forumTrashPosts(
    @AuthUser() user: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
    @Args('forumId', { type: () => ID, nullable: true })
    forumId: string | null,
    @Args('search', { type: () => String, nullable: true })
    search: string | null,
  ): Promise<ForumTrashedPostPageModel> {
    const result = await this.execute(
      this.trash.posts(user.id, page, limit, forumId ?? null, search ?? null),
    );
    const cards = await this.cards(
      result.items.flatMap((item) => [item.authorId, item.deletedById]),
    );
    return {
      ...result,
      items: result.items.map(({ authorId, deletedById, ...item }) => ({
        ...item,
        author: cards.get(authorId) ?? null,
        deletedBy: deletedById ? (cards.get(deletedById) ?? null) : null,
      })),
    };
  }

  @Query(() => ForumPurgedPageModel)
  async forumPurgedLog(
    @AuthUser() user: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ): Promise<ForumPurgedPageModel> {
    const result = await this.execute(this.trash.purged(user.id, page, limit));
    const cards = await this.cards(result.items.map((item) => item.purgedById));
    return {
      ...result,
      items: result.items.map(({ purgedById, kind, ...item }) => ({
        ...item,
        kind: ForumPurgedKind[kind],
        purgedBy: purgedById ? (cards.get(purgedById) ?? null) : null,
      })),
    };
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean, {
    description: 'Erases a trashed topic for good. Platform owner only.',
  })
  purgeForumTopic(
    @AuthUser() user: AuthenticatedUser,
    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('reason') reason: string,
  ) {
    return this.execute(this.trash.purgeTopic(user.id, topicId, reason));
  }

  @Query(() => ForumTrashRetentionModel)
  forumTrashRetention(@AuthUser() user: AuthenticatedUser) {
    return this.execute(this.trash.retention(user.id));
  }

  @RequireAdminOperation()
  @Mutation(() => ForumTrashRetentionModel)
  setForumTrashRetention(
    @AuthUser() user: AuthenticatedUser,
    @Args('days', { type: () => Int }) days: number,
  ) {
    return this.execute(this.trash.setRetention(user.id, days));
  }

  private async cards(ids: Array<string | null>) {
    const unique = [...new Set(ids.filter((id): id is string => !!id))];
    return new Map(
      (await this.members.cards(unique)).map((card) => [card.id, card]),
    );
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (error) {
      throw forumHttpError(error);
    }
  }
}
