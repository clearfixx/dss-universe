/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/presentation/forum-signatures.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of forum signatures, including the signature under each post.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  GraphQLISODateTime,
  ID,
  Mutation,
  ObjectType,
  Parent,
  Query,
  registerEnumType,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import DataLoader from 'dataloader';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { OptionalViewerJwtGuard } from '@api/core/auth/guards/optional-viewer-jwt.guard';

import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumSignaturesService } from '../infrastructure/prisma-forum-signatures';
import { ForumPostModel } from './forum-topics.resolver';

enum SignatureControlEnum {
  CAN_BAN = 'CAN_BAN',
  BANNED = 'BANNED',
}
registerEnumType(SignatureControlEnum, { name: 'ForumSignatureControl' });

@ObjectType('ForumSignatureBan')
class SignatureBanModel {
  @Field() reason!: string;
  @Field(() => GraphQLISODateTime, { nullable: true })
  expiresAt!: Date | null;
}

@ObjectType('ForumOwnSignature')
class OwnSignatureModel {
  @Field() text!: string;
  @Field({ description: 'The platform switch.' }) enabled!: boolean;
  @Field(() => SignatureBanModel, { nullable: true })
  ban!: SignatureBanModel | null;
}

type Loaders = {
  text: DataLoader<string, string | null>;
  control: DataLoader<string, 'CAN_BAN' | 'BANNED' | null>;
};
type RequestContext = { req: { user?: AuthenticatedUser } };

const perRequest = new WeakMap<object, Loaders>();

@Resolver(() => ForumPostModel)
export class ForumSignaturesResolver {
  constructor(private readonly signatures: ForumSignaturesService) {}

  @ResolveField(() => String, {
    nullable: true,
    description: 'Null when empty, banned or signatures are switched off.',
  })
  authorSignature(
    @Parent() post: ForumPostModel,
    @Context() context: RequestContext,
  ): Promise<string | null> {
    return this.loaders(context).text.load(post.authorId);
  }

  @ResolveField(() => SignatureControlEnum, {
    nullable: true,
    description: 'Set when the viewer may ban or unban this signature.',
  })
  signatureControl(
    @Parent() post: ForumPostModel,
    @Context() context: RequestContext,
  ) {
    return this.loaders(context).control.load(post.authorId);
  }

  @Query(() => OwnSignatureModel)
  @UseGuards(JwtAuthGuard)
  viewerForumSignature(@AuthUser() user: AuthenticatedUser) {
    return this.signatures.own(user.id);
  }

  @Mutation(() => OwnSignatureModel)
  @UseGuards(JwtAuthGuard)
  updateForumSignature(
    @AuthUser() user: AuthenticatedUser,
    @Args('text') text: string,
  ) {
    return this.execute(this.signatures.save(user.id, text));
  }

  @Query(() => Boolean)
  @UseGuards(OptionalViewerJwtGuard)
  forumSignaturesEnabled() {
    return this.signatures.enabled();
  }

  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard)
  setForumSignaturesEnabled(
    @AuthUser() user: AuthenticatedUser,
    @Args('enabled') enabled: boolean,
  ) {
    return this.execute(this.signatures.setEnabled(user.id, enabled));
  }

  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard)
  banForumSignature(
    @AuthUser() user: AuthenticatedUser,
    @Args('userId', { type: () => ID }) userId: string,
    @Args('reason') reason: string,
    @Args('until', { type: () => GraphQLISODateTime, nullable: true })
    until?: Date,
  ) {
    return this.execute(
      this.signatures.banSignature(user.id, userId, reason, until ?? null),
    );
  }

  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard)
  liftForumSignatureBan(
    @AuthUser() user: AuthenticatedUser,
    @Args('userId', { type: () => ID }) userId: string,
  ) {
    return this.execute(this.signatures.liftBan(user.id, userId));
  }

  private loaders(context: RequestContext): Loaders {
    let loaders = perRequest.get(context.req);
    if (!loaders) {
      const viewerId = context.req.user?.id;
      loaders = {
        text: new DataLoader(async (ids) => {
          const map = await this.signatures.visible(ids);
          return ids.map((id) => map.get(id) ?? null);
        }),
        control: new DataLoader(async (ids) => {
          const map = viewerId
            ? await this.signatures.controls(viewerId, ids)
            : new Map<string, 'CAN_BAN' | 'BANNED'>();
          return ids.map((id) => map.get(id) ?? null);
        }),
      };
      perRequest.set(context.req, loaders);
    }
    return loaders;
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
