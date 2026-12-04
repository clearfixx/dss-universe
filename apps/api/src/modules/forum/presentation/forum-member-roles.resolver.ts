/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-member-roles.resolver.ts
 *
 * 🎯 Purpose:
 * Public GraphQL of a member's forum duties, as the viewer may see them.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  ID,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';

import { OptionalViewerJwtGuard } from '@api/core/auth/guards/optional-viewer-jwt.guard';

import { ForumMemberRolesService } from '../infrastructure/prisma-forum-member-roles';

@ObjectType('ForumModeratorSection')
class ForumModeratorSectionModel {
  @Field(() => ID) id!: string;
  @Field() title!: string;
  @Field() category!: boolean;
}

@ObjectType('ForumCuratedTopic')
class ForumCuratedTopicModel {
  @Field(() => ID) id!: string;
  @Field() title!: string;
}

@ObjectType('ForumMemberRoles')
class ForumMemberRolesModel {
  @Field(() => [ForumModeratorSectionModel])
  sections!: ForumModeratorSectionModel[];
  @Field(() => [ForumCuratedTopicModel]) topics!: ForumCuratedTopicModel[];
}

@Resolver()
export class ForumMemberRolesResolver {
  constructor(private readonly roles: ForumMemberRolesService) {}

  @Query(() => ForumMemberRolesModel)
  @UseGuards(OptionalViewerJwtGuard)
  forumMemberRoles(
    @Args('userId', { type: () => ID }) userId: string,
    @Context() ctx: { req: { user?: { id: string } } },
  ) {
    return this.roles.roles(ctx.req.user?.id ?? null, userId);
  }
}
