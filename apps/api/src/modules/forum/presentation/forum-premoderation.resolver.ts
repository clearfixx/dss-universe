/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-premoderation.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of premoderation: the forum setting, submissions and the
 * moderators' queue.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Context,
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
import { ForumCommandError } from '../domain/errors/forum-command.error';
import {
  ForumPremoderationService,
  type ForumSubmissionView,
} from '../infrastructure/prisma-forum-premoderation';
import { ForumTopicPollInput } from './forum-curation.resolver';
import { ForumMemberModel } from './forum-read-models.resolver';
import {
  CreateForumReplyInput,
  CreateForumTopicInput,
} from './forum-topics.resolver';

enum PremoderationModeEnum {
  OFF = 'OFF',
  NEWCOMERS = 'NEWCOMERS',
  ALL = 'ALL',
}
registerEnumType(PremoderationModeEnum, { name: 'ForumPremoderationMode' });

enum SubmissionStatusEnum {
  PENDING = 'PENDING',
  REJECTED = 'REJECTED',
}
registerEnumType(SubmissionStatusEnum, { name: 'ForumSubmissionStatus' });

@ObjectType('ForumPremoderationSetting')
class PremoderationSettingModel {
  @Field(() => PremoderationModeEnum) mode!: string;
  @Field(() => Int, {
    description: 'Newcomers wait until they have this many published posts.',
  })
  threshold!: number;
}

@ObjectType('ForumSubmissionPoll')
class SubmissionPollModel {
  @Field() question!: string;
  @Field(() => [String]) options!: string[];
  @Field(() => String, { description: 'OPEN or ANONYMOUS' })
  visibility!: string;
  @Field(() => Int) maxChoices!: number;
}

@ObjectType('ForumSubmission')
class SubmissionModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) forumId!: string;
  @Field() forumTitle!: string;
  @Field(() => ID, { nullable: true }) topicId!: string | null;
  @Field() title!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  author!: ForumMemberModel | null;
  @Field(() => SubmissionStatusEnum) status!: string;
  @Field() documentJson!: string;
  @Field() excerpt!: string;
  @Field(() => [String]) tags!: string[];
  @Field(() => SubmissionPollModel, { nullable: true })
  poll!: SubmissionPollModel | null;
  @Field(() => GraphQLISODateTime) createdAt!: Date;
  @Field(() => String, { nullable: true }) rejectionReason!: string | null;
}

@ObjectType('ForumSubmissionQueue')
class SubmissionQueueModel {
  @Field(() => Int) total!: number;
  @Field(() => [SubmissionModel]) items!: SubmissionModel[];
}

type ClientContext = {
  req?: { ip?: string; get?: (name: string) => string | undefined };
};
const clientInfo = (ctx: ClientContext) => ({
  ipAddress: ctx.req?.ip ?? null,
  userAgent: ctx.req?.get?.('user-agent') ?? null,
});

const MAX_QUEUE = 50;

/**
 * A wrapper type on purpose: the global pipe would turn an absent poll into an
 * empty one and refuse every held topic without it. The schema checks the
 * shape and `checkPoll` the rules.
 */
type OptionalPoll = Readonly<ForumTopicPollInput> | null;

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumPremoderationResolver {
  constructor(
    private readonly premoderation: ForumPremoderationService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Query(() => PremoderationSettingModel)
  forumPremoderation(@Args('forumId', { type: () => ID }) forumId: string) {
    return this.premoderation.setting(forumId);
  }

  @Mutation(() => PremoderationSettingModel)
  setForumPremoderation(
    @AuthUser() actor: AuthenticatedUser,
    @Args('forumId', { type: () => ID }) forumId: string,
    @Args('mode', { type: () => PremoderationModeEnum })
    mode: PremoderationModeEnum,
    @Args('threshold', { type: () => Int }) threshold: number,
  ) {
    return this.execute(
      this.premoderation.setSetting(actor.id, forumId, mode, threshold),
    );
  }

  @Mutation(() => ID, {
    description: 'Queues a new topic of an author whose posts wait.',
  })
  submitForumTopic(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateForumTopicInput,
    @Context() ctx: ClientContext,
    @Args('tagIds', { type: () => [ID], nullable: true }) tagIds?: string[],
    @Args('poll', { type: () => ForumTopicPollInput, nullable: true })
    poll?: OptionalPoll,
  ) {
    return this.execute(
      this.premoderation.submit(
        actor.id,
        {
          ...input,
          tagIds: tagIds ?? input.tagIds ?? [],
          poll: poll ? { ...poll } : null,
        },
        clientInfo(ctx),
      ),
    );
  }

  @Mutation(() => ID)
  submitForumReply(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: CreateForumReplyInput,
    @Context() ctx: ClientContext,
  ) {
    return this.execute(
      this.premoderation.submit(
        actor.id,
        {
          topicId: input.topicId,
          documentJson: input.documentJson,
          replyToNumber: input.replyToNumber ?? null,
          quotedNumbers: input.quotedNumbers ?? [],
        },
        clientInfo(ctx),
      ),
    );
  }

  @Mutation(() => Boolean)
  reviseForumSubmission(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
    @Args('documentJson') documentJson: string,
  ) {
    return this.execute(this.premoderation.revise(actor.id, id, documentJson));
  }

  @Mutation(() => Boolean)
  withdrawForumSubmission(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.execute(this.premoderation.withdraw(actor.id, id));
  }

  @Query(() => [SubmissionModel], {
    description: "The viewer's own waiting and rejected posts.",
  })
  async myForumSubmissions(
    @AuthUser() actor: AuthenticatedUser,
    @Args('forumId', { type: () => ID, nullable: true }) forumId?: string,
    @Args('topicId', { type: () => ID, nullable: true }) topicId?: string,
  ) {
    return this.withAuthors(
      await this.premoderation.mine(actor.id, { forumId, topicId }),
    );
  }

  @Query(() => SubmissionQueueModel)
  async forumSubmissionQueue(
    @AuthUser() actor: AuthenticatedUser,
    @Args('limit', { type: () => Int, defaultValue: 10 }) limit: number,
  ) {
    const queue = await this.execute(
      this.premoderation.queue(
        actor.id,
        Math.min(MAX_QUEUE, Math.max(1, limit)),
      ),
    );
    return { total: queue.total, items: await this.withAuthors(queue.items) };
  }

  @Mutation(() => ID, { description: 'Publishes and returns the post ID.' })
  async approveForumSubmission(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return (await this.execute(this.premoderation.approve(actor.id, id)))
      .postId;
  }

  @Mutation(() => Boolean)
  rejectForumSubmission(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
    @Args('reason') reason: string,
  ) {
    return this.execute(this.premoderation.reject(actor.id, id, reason));
  }

  private async withAuthors(rows: readonly ForumSubmissionView[]) {
    const cards = new Map(
      (
        await this.members.cards([...new Set(rows.map((row) => row.authorId))])
      ).map((card) => [card.id, card]),
    );
    return rows.map(({ authorId, ...row }) => ({
      ...row,
      author: cards.get(authorId) ?? null,
    }));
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
        case 'RATE_LIMITED':
          throw new HttpException(error.message, HttpStatus.TOO_MANY_REQUESTS);
        default:
          throw new BadRequestException(error.message);
      }
    }
  }
}
