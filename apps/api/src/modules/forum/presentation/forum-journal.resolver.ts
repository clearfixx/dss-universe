/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-journal.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL for the forum moderation journal.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  GraphQLISODateTime,
  ID,
  Int,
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
import {
  ForumJournalService,
  type ForumJournalKind,
} from '../infrastructure/prisma-forum-journal';
import { forumHttpError } from './forum-http-error';
import { ForumMemberModel } from './forum-read-models.resolver';

const JournalKindEnum: Record<ForumJournalKind, ForumJournalKind> = {
  ALL: 'ALL',
  TOPICS: 'TOPICS',
  POSTS: 'POSTS',
  USERS: 'USERS',
  SYSTEM: 'SYSTEM',
};
registerEnumType(JournalKindEnum, { name: 'ForumJournalKind' });

@ObjectType('ForumJournalEntry')
class ForumJournalEntryModel {
  @Field(() => ID) id!: string;
  @Field({ description: 'e.g. post_hidden, topic_trashed.' }) action!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  actor!: ForumMemberModel | null;
  @Field({ description: 'Done by the system, not by a person.' })
  automatic!: boolean;
  @Field(() => ID, { nullable: true }) forumId!: string | null;
  @Field(() => ForumMemberModel, {
    nullable: true,
    description: 'The member the event is about.',
  })
  subject!: ForumMemberModel | null;
  @Field(() => String, { nullable: true }) sanctionKind!: string | null;
  @Field(() => String, { nullable: true }) expiresAt!: string | null;
  @Field(() => String, {
    nullable: true,
    description: 'name=value pairs of a settings change, separated by «;».',
  })
  change!: string | null;
  @Field(() => ID, { nullable: true }) topicId!: string | null;
  @Field(() => String, { nullable: true }) topicTitle!: string | null;
  @Field(() => Int, { nullable: true }) postNumber!: number | null;
  @Field(() => String, { nullable: true }) reason!: string | null;
  @Field(() => String, { nullable: true }) comment!: string | null;
  @Field(() => ID, { nullable: true }) fromForumId!: string | null;
  @Field(() => ID, { nullable: true }) toForumId!: string | null;
  @Field(() => GraphQLISODateTime) occurredAt!: Date;
}

@ObjectType('ForumJournalPage')
class ForumJournalPageModel {
  @Field(() => [ForumJournalEntryModel]) items!: ForumJournalEntryModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) limit!: number;
}

@ObjectType('ForumJournalSummary')
class ForumJournalSummaryModel {
  @Field(() => Int) total!: number;
  @Field(() => Int) last30Days!: number;
  @Field(() => Int) previous30Days!: number;
  @Field(() => String, { nullable: true }) topAction!: string | null;
  @Field() canViewPeople!: boolean;
  @Field(() => [ForumMemberModel]) moderators!: ForumMemberModel[];
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumJournalResolver {
  constructor(
    private readonly journal: ForumJournalService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Query(() => ForumJournalPageModel, {
    description:
      'Forum moderation events of the sections the viewer moderates, newest first.',
  })
  async forumModerationJournal(
    @AuthUser() user: AuthenticatedUser,
    @Args('kind', { type: () => JournalKindEnum, defaultValue: 'ALL' })
    kind: ForumJournalKind,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
    @Args('action', { type: () => String, nullable: true })
    action: string | null,
    @Args('moderatorId', { type: () => ID, nullable: true })
    moderatorId: string | null,
    @Args('forumId', { type: () => ID, nullable: true })
    forumId: string | null,
    @Args('days', { type: () => Int, nullable: true }) days: number | null,
    @Args('search', { type: () => String, nullable: true })
    search: string | null,
  ): Promise<ForumJournalPageModel> {
    const result = await this.execute(
      this.journal.list(
        user.id,
        {
          kind,
          action: action || null,
          moderatorId: moderatorId || null,
          forumId: forumId || null,
          days: days ?? null,
          search: search ?? null,
        },
        page,
        limit,
      ),
    );
    const cards = await this.cards(
      result.items.flatMap((item) => [item.actorId, item.subjectId]),
    );
    return {
      ...result,
      items: result.items.map(({ actorId, subjectId, ...item }) => ({
        ...item,
        actor: actorId ? (cards.get(actorId) ?? null) : null,
        subject: subjectId ? (cards.get(subjectId) ?? null) : null,
      })),
    };
  }

  @Query(() => ForumJournalSummaryModel)
  async forumModerationJournalSummary(
    @AuthUser() user: AuthenticatedUser,
  ): Promise<ForumJournalSummaryModel> {
    const { moderatorIds, ...summary } = await this.execute(
      this.journal.summary(user.id),
    );
    return {
      ...summary,
      moderators: [...(await this.cards(moderatorIds)).values()],
    };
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
