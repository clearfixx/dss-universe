/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/presentation/graphql/resolvers/community-pulse.resolver.ts
 *
 * 🎯 Purpose:
 * GraphQL of the community block, the browser presence signal and the
 * owner's birthday.
 *
 * ⚠️ Important:
 * `touchPresence` does the counting through the presence interceptor, which
 * counts a guest only when the browser presents its presence cookie.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Field,
  GraphQLISODateTime,
  ID,
  InputType,
  Int,
  Mutation,
  ObjectType,
  Query,
  registerEnumType,
  Resolver,
} from '@nestjs/graphql';
import { IsBoolean, IsInt, IsOptional } from 'class-validator';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { PermittedWhileReadOnly } from '@api/core/auth/decorators/permitted-while-read-only.decorator';
import { OptionalViewerJwtGuard } from '@api/core/auth/guards/optional-viewer-jwt.guard';

import { CommunityPulseService } from '../../../application/services/community-pulse.service';
import type { PulseRole } from '../../../domain/community-pulse.rules';

enum PulseRoleEnum {
  ADMIN = 'ADMIN',
  MODERATOR = 'MODERATOR',
  CONTRIBUTOR = 'CONTRIBUTOR',
  MEMBER = 'MEMBER',
}
registerEnumType(PulseRoleEnum, { name: 'CommunityPulseRole' });

@ObjectType('CommunityPulseMember')
class PulseMemberModel {
  @Field(() => ID) id!: string;
  @Field() username!: string;
  @Field(() => String, { nullable: true }) displayName!: string | null;
  @Field(() => PulseRoleEnum) role!: PulseRole;
}

@ObjectType('CommunityPresenceRecord')
class PresenceRecordModel {
  @Field(() => Int) count!: number;
  @Field(() => GraphQLISODateTime) reachedAt!: Date;
}

@ObjectType('CommunityPulse')
class CommunityPulseModel {
  @Field(() => Int) totalOnline!: number;
  @Field(() => Int) onlineMembers!: number;
  @Field(() => Int) onlineGuests!: number;
  @Field(() => [PulseMemberModel], {
    description: 'Online members the viewer may see by name, team first.',
  })
  online!: PulseMemberModel[];
  @Field(() => PresenceRecordModel, { nullable: true })
  record!: PresenceRecordModel | null;
  @Field(() => PulseMemberModel, { nullable: true })
  newestMember!: PulseMemberModel | null;
  @Field(() => [PulseMemberModel]) birthdays!: PulseMemberModel[];
}

@ObjectType('BirthdaySettings')
class BirthdaySettingsModel {
  @Field(() => Int, { nullable: true }) day!: number | null;
  @Field(() => Int, { nullable: true }) month!: number | null;
  @Field() visible!: boolean;
}

@InputType()
class BirthdayInput {
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  day?: number | null;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  month?: number | null;

  @Field()
  @IsBoolean()
  visible!: boolean;
}

@Resolver()
export class CommunityPulseResolver {
  constructor(private readonly pulse: CommunityPulseService) {}

  @Query(() => CommunityPulseModel)
  @UseGuards(OptionalViewerJwtGuard)
  communityPulse(
    @Context() context: { req: { user?: AuthenticatedUser } },
  ): Promise<CommunityPulseModel> {
    return this.pulse.read(context.req.user?.id);
  }

  @Mutation(() => Boolean, {
    description: 'Browser presence signal; send the dss_presence cookie.',
  })
  @UseGuards(OptionalViewerJwtGuard)
  @PermittedWhileReadOnly()
  async touchPresence(): Promise<boolean> {
    await this.pulse.noteVisit();
    return true;
  }

  @Query(() => BirthdaySettingsModel)
  @UseGuards(JwtAuthGuard)
  viewerBirthday(
    @AuthUser() user: AuthenticatedUser,
  ): Promise<BirthdaySettingsModel> {
    return this.pulse.birthday(user.id);
  }

  @Mutation(() => BirthdaySettingsModel)
  @UseGuards(JwtAuthGuard)
  updateBirthday(
    @AuthUser() user: AuthenticatedUser,
    @Args('input') input: BirthdayInput,
  ): Promise<BirthdaySettingsModel> {
    return this.pulse.saveBirthday(user.id, {
      day: input.day ?? null,
      month: input.month ?? null,
      visible: input.visible,
    });
  }
}
