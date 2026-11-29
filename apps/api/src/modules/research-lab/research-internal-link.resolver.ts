import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  InputType,
  Mutation,
  ObjectType,
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import { IsArray, IsEnum, IsString } from 'class-validator';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { ResearchLabCommandError } from './domain/errors/research-lab-command.error';
import { ResearchInternalLinkService } from './infrastructure/research-internal-link.service';
import { ResearchInternalLinkKind } from './domain/types/research-lab.type';

registerEnumType(ResearchInternalLinkKind, {
  name: 'ResearchInternalLinkType',
});

@InputType()
class ResearchInternalLinkInput {
  @Field(() => ID) @IsString() targetPageId!: string;
  @Field(() => ResearchInternalLinkKind)
  @IsEnum(ResearchInternalLinkKind)
  type!: ResearchInternalLinkKind;
  @Field() @IsString() anchorText!: string;
}

@InputType()
class ResearchReplaceInternalLinksInput {
  @Field(() => ID) @IsString() sourcePageId!: string;
  @Field(() => [ResearchInternalLinkInput])
  @IsArray()
  expected!: ResearchInternalLinkInput[];
  @Field(() => [ResearchInternalLinkInput])
  @IsArray()
  links!: ResearchInternalLinkInput[];
}

@ObjectType()
class ResearchInternalLinkReceipt {
  @Field(() => ID) sourcePageId!: string;
  @Field() count!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class ResearchInternalLinkResolver {
  constructor(private readonly links: ResearchInternalLinkService) {}

  @Mutation(() => ResearchInternalLinkReceipt)
  async replaceResearchInternalLinks(
    @AuthUser() actor: AuthenticatedUser,
    @Args('input') input: ResearchReplaceInternalLinksInput,
  ) {
    try {
      const result = await this.links.replace(
        actor.id,
        input.sourcePageId,
        input.expected,
        input.links,
      );
      return { sourcePageId: result.sourcePageId, count: result.links.length };
    } catch (error) {
      if (!(error instanceof ResearchLabCommandError)) throw error;
      if (error.code === 'ACCESS_DENIED')
        throw new ForbiddenException(error.message);
      if (error.code === 'NOT_FOUND')
        throw new NotFoundException(error.message);
      if (error.code === 'INVALID_STATE')
        throw new BadRequestException(error.message);
      throw new ConflictException(error.message);
    }
  }
}
