/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-reports.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of post reports and the moderators' queue.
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
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import { ForumReportCategory } from '../domain/types/forum-report.type';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumReportsService } from '../infrastructure/prisma-forum-reports';
import {
  FORUM_MEMBER_CARDS,
  type ForumMemberCardReader,
} from '../contracts/forum-member-cards.contract';
import { ForumMemberModel } from './forum-read-models.resolver';

registerEnumType(ForumReportCategory, { name: 'ForumReportCategory' });

@ObjectType('ForumPostReport')
class ForumPostReportModel {
  @Field(() => ForumMemberModel, { nullable: true })
  reporter!: ForumMemberModel | null;
  @Field(() => ForumReportCategory) category!: ForumReportCategory;
  @Field(() => String, { nullable: true }) comment!: string | null;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
}

@ObjectType('ForumReportedPost')
class ForumReportedPostModel {
  @Field(() => ID) postId!: string;
  @Field(() => Int) postNumber!: number;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field() forumTitle!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  author!: ForumMemberModel | null;
  @Field() excerpt!: string;
  @Field({ description: 'The reports already hide the text from readers.' })
  autoHidden!: boolean;
  @Field(() => ForumReportCategory, {
    description: 'The reason named most often.',
  })
  category!: ForumReportCategory;
  @Field(() => [ForumPostReportModel]) reports!: ForumPostReportModel[];
}

@ObjectType('ForumReportQueue')
class ForumReportQueueModel {
  @Field(() => Int, { description: 'Reported posts waiting for a decision.' })
  total!: number;
  @Field(() => [ForumReportedPostModel]) items!: ForumReportedPostModel[];
}

const MAX_QUEUE = 50;

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumReportsResolver {
  constructor(
    private readonly reports: ForumReportsService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Query(() => Int, {
    description: 'Reporters needed to hide a post; 0 means off.',
  })
  forumAutoHideThreshold() {
    return this.reports.autoHideThreshold();
  }

  @Mutation(() => Int)
  setForumAutoHideThreshold(
    @AuthUser() actor: AuthenticatedUser,
    @Args('threshold', { type: () => Int }) threshold: number,
  ) {
    return this.execute(this.reports.setAutoHideThreshold(actor.id, threshold));
  }

  @Mutation(() => Boolean)
  reportForumPost(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('category', { type: () => ForumReportCategory })
    category: ForumReportCategory,
    @Args('comment', { type: () => String, nullable: true })
    comment?: string,
  ) {
    return this.execute(
      this.reports.report(actor.id, postId, category, comment ?? null),
    );
  }

  @Query(() => ForumReportQueueModel, {
    description: 'Only posts of sections the actor may moderate.',
  })
  async forumReportQueue(
    @AuthUser() actor: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 10 }) limit: number,
    @Args('autoHiddenOnly', { type: () => Boolean, defaultValue: false })
    autoHiddenOnly: boolean,
  ): Promise<ForumReportQueueModel> {
    const queue = await this.execute(
      this.reports.queue(
        actor.id,
        Math.min(MAX_QUEUE, Math.max(1, limit)),
        autoHiddenOnly,
      ),
    );
    const ids = queue.items.flatMap((item) => [
      item.authorId,
      ...item.reports.map((report) => report.reporterId),
    ]);
    const cards = new Map(
      (await this.members.cards([...new Set(ids)])).map((card) => [
        card.id,
        card,
      ]),
    );
    return {
      total: queue.total,
      items: queue.items.map(({ authorId, reports, ...item }) => ({
        ...item,
        author: cards.get(authorId) ?? null,
        reports: reports.map(({ reporterId, ...report }) => ({
          ...report,
          reporter: cards.get(reporterId) ?? null,
        })),
      })),
    };
  }

  @Mutation(() => Int, {
    description: 'Closes the open reports of a post as unfounded.',
  })
  dismissForumPostReports(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
  ) {
    return this.execute(this.reports.dismiss(actor.id, postId));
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
