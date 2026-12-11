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
  ID,
  InputType,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { IsInt, IsOptional, IsString, Min } from 'class-validator';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { OptionalViewerJwtGuard } from '@api/core/auth/guards/optional-viewer-jwt.guard';
import { ResearchLabCommandError } from './domain/errors/research-lab-command.error';
import { ResearchLabDelivery } from './infrastructure/research-lab-delivery';
import {
  ResearchNavigationService,
  type NavigationTarget,
} from './infrastructure/research-navigation.service';

@ObjectType()
class ResearchNavigationEntry {
  @Field(() => ID) id!: string;
  @Field(() => ID, { nullable: true }) parentId!: string | null;
  @Field(() => Int) position!: number;
  @Field() targetKind!: string;
  @Field(() => ID) targetId!: string;
  @Field() slug!: string;
  @Field() title!: string;
  @Field(() => [ResearchNavigationEntry]) children!: ResearchNavigationEntry[];
}

@ObjectType()
class ResearchNavigationReceipt {
  @Field(() => ID) id!: string;
  @Field() language!: string;
  @Field(() => ID, { nullable: true }) parentId!: string | null;
  @Field(() => Int) position!: number;
}

@InputType()
class ResearchCreateNavigationInput {
  @Field() @IsString() language!: string;
  @Field(() => ID, { nullable: true }) @IsOptional() @IsString() parentId?:
    | string
    | null;
  @Field(() => Int) @IsInt() @Min(0) position!: number;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  categoryId?: string;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  manualId?: string;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  collectionId?: string;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  pageId?: string;
}

@InputType()
class ResearchMoveNavigationInput {
  @Field(() => ID) @IsString() id!: string;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  expectedParentId!: string | null;
  @Field(() => Int) @IsInt() @Min(0) expectedPosition!: number;
  @Field(() => ID, { nullable: true }) @IsOptional() @IsString() parentId!:
    | string
    | null;
  @Field(() => Int) @IsInt() @Min(0) position!: number;
}

@InputType()
class ResearchRemoveNavigationInput {
  @Field(() => ID) @IsString() id!: string;
  @Field(() => ID, { nullable: true })
  @IsOptional()
  @IsString()
  expectedParentId!: string | null;
  @Field(() => Int) @IsInt() @Min(0) expectedPosition!: number;
}

@Resolver()
@UseGuards(OptionalViewerJwtGuard)
export class ResearchNavigationReadResolver {
  constructor(private readonly delivery: ResearchLabDelivery) {}

  private validateLanguage(language: string): void {
    if (!/^[a-z]{2}(?:-[A-Z]{2})?$/.test(language))
      throw new BadRequestException('Invalid navigation language.');
  }

  @Query(() => [ResearchNavigationEntry])
  researchNavigation(
    @Context() context: { req: { user?: AuthenticatedUser } },
    @Args('language') language: string,
  ) {
    this.validateLanguage(language);
    return this.delivery.navigation(context.req.user?.id ?? null, language);
  }

  @Query(() => [ResearchNavigationEntry])
  async researchNavigationEntries(
    @Context() context: { req: { user?: AuthenticatedUser } },
    @Args('language') language: string,
  ) {
    this.validateLanguage(language);
    const nodes = await this.delivery.navigation(
      context.req.user?.id ?? null,
      language,
    );
    const entries: typeof nodes = [];
    const append = (children: typeof nodes): void => {
      for (const node of children) {
        entries.push(node);
        append(node.children);
      }
    };
    append(nodes);
    return entries;
  }
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchNavigationCommandResolver {
  constructor(private readonly navigation: ResearchNavigationService) {}

  private async execute<T>(operation: Promise<T>) {
    try {
      return await operation;
    } catch (error) {
      if (!(error instanceof ResearchLabCommandError)) throw error;
      switch (error.code) {
        case 'ACCESS_DENIED':
          throw new ForbiddenException(error.message);
        case 'NOT_FOUND':
          throw new NotFoundException(error.message);
        case 'INVALID_STATE':
          throw new BadRequestException(error.message);
        default:
          throw new ConflictException(error.message);
      }
    }
  }

  @Mutation(() => ResearchNavigationReceipt)
  createResearchNavigationNode(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: ResearchCreateNavigationInput,
  ) {
    const { language, parentId, position, ...targets } = input;
    return this.execute(
      this.navigation.create(actor.id, {
        language,
        parentId,
        position,
        target: targets as NavigationTarget,
      }),
    );
  }

  @Mutation(() => ResearchNavigationReceipt)
  moveResearchNavigationNode(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: ResearchMoveNavigationInput,
  ) {
    return this.execute(this.navigation.move(actor.id, input));
  }

  @Mutation(() => Boolean)
  removeResearchNavigationNode(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: ResearchRemoveNavigationInput,
  ) {
    return this.execute(this.navigation.remove(actor.id, input));
  }
}
