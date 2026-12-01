import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import {
  AuthUser,
  JwtAuthGuard,
  PermittedWhileReadOnly,
  type AuthenticatedUser,
} from '@api/core/auth';
import { ResearchLabCommandError } from './domain/errors/research-lab-command.error';
import {
  ResearchSubscriptionTargetType,
  ResearchSubscriptionsService,
} from './infrastructure/research-subscriptions.service';

registerEnumType(ResearchSubscriptionTargetType, {
  name: 'ResearchSubscriptionTargetType',
});

@ObjectType('ResearchSubscription')
class ResearchSubscriptionModel {
  @Field(() => ID) id!: string;
  @Field(() => ResearchSubscriptionTargetType)
  targetType!: ResearchSubscriptionTargetType;
  @Field(() => ID) targetId!: string;
  @Field() createdAt!: string;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchSubscriptionsResolver {
  constructor(private readonly subscriptions: ResearchSubscriptionsService) {}

  @Mutation(() => Boolean)
  @PermittedWhileReadOnly()
  subscribeResearchTarget(
    @AuthUser() actor: AuthenticatedUser,
    @Args('targetType', { type: () => ResearchSubscriptionTargetType })
    targetType: ResearchSubscriptionTargetType,
    @Args('targetId', { type: () => ID }) targetId: string,
  ) {
    return this.execute(
      this.subscriptions.subscribe(actor.id, targetType, targetId),
    );
  }

  @Mutation(() => Boolean)
  @PermittedWhileReadOnly()
  unsubscribeResearchTarget(
    @AuthUser() actor: AuthenticatedUser,
    @Args('targetType', { type: () => ResearchSubscriptionTargetType })
    targetType: ResearchSubscriptionTargetType,
    @Args('targetId', { type: () => ID }) targetId: string,
  ) {
    return this.execute(
      this.subscriptions.unsubscribe(actor.id, targetType, targetId),
    );
  }

  @Query(() => Boolean)
  researchTargetSubscribed(
    @AuthUser() actor: AuthenticatedUser,
    @Args('targetType', { type: () => ResearchSubscriptionTargetType })
    targetType: ResearchSubscriptionTargetType,
    @Args('targetId', { type: () => ID }) targetId: string,
  ) {
    return this.execute(
      this.subscriptions.isSubscribed(actor.id, targetType, targetId),
    );
  }

  @Query(() => [ResearchSubscriptionModel])
  async researchSubscriptions(
    @AuthUser() actor: AuthenticatedUser,
    @Args('limit', { type: () => Int, nullable: true }) limit?: number,
  ): Promise<ResearchSubscriptionModel[]> {
    const records = await this.execute(
      this.subscriptions.list(actor.id, limit),
    );
    return records.map((record) => ({
      ...record,
      createdAt: record.createdAt.toISOString(),
    }));
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (error) {
      if (!(error instanceof ResearchLabCommandError)) throw error;
      switch (error.code) {
        case 'ACCESS_DENIED':
          throw new ForbiddenException(error.message);
        case 'NOT_FOUND':
          throw new NotFoundException(error.message);
        default:
          throw new BadRequestException(error.message);
      }
    }
  }
}
