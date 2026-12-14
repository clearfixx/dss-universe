/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Composition · Admin user accounts
 * 📄 File: apps/api/src/composition/admin-user-accounts/admin-user-accounts.graphql.ts
 *
 * 🎯 Purpose:
 * GraphQL surface of the administrator password, email and gamification
 * actions on one account. Every operation needs users.accounts.manage.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { Field, ID, InputType, Int, ObjectType } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query, Resolver } from '@nestjs/graphql';
import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';

import {
  AdminUserAccountsService,
  type AdminUserGamification,
} from './admin-user-accounts.service';

@InputType()
export class SetAdminUserPasswordInput {
  @Field(() => String)
  @IsString()
  @MinLength(8)
  @MaxLength(128)
  password!: string;
}

@InputType()
export class ChangeAdminUserEmailInput {
  @Field(() => String)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

@ObjectType('AdminUserTitleGrant')
export class AdminUserTitleGrantModel {
  @Field(() => ID)
  grantId!: string;

  @Field()
  name!: string;

  @Field()
  color!: string;

  @Field()
  badge!: string;

  @Field()
  grantedAt!: string;

  @Field()
  selected!: boolean;
}

@ObjectType('AdminUserAchievementAward')
export class AdminUserAchievementAwardModel {
  @Field(() => ID)
  awardId!: string;

  @Field()
  name!: string;

  @Field()
  kind!: string;

  @Field()
  reason!: string;

  @Field()
  awardedAt!: string;

  @Field()
  revoked!: boolean;
}

@ObjectType('AdminUserGamification')
export class AdminUserGamificationModel implements AdminUserGamification {
  @Field(() => Int)
  level!: number;

  @Field(() => Int)
  communityPoints!: number;

  @Field(() => Int)
  reputation!: number;

  @Field(() => [AdminUserTitleGrantModel])
  titles!: AdminUserTitleGrantModel[];

  @Field(() => [AdminUserAchievementAwardModel])
  achievements!: AdminUserAchievementAwardModel[];
}

@Resolver()
export class AdminUserAccountsResolver {
  constructor(private readonly service: AdminUserAccountsService) {}

  @Query(() => AdminUserGamificationModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersAccountsManage)
  adminUserGamification(
    @Args('userId', { type: () => ID }) userId: string,
  ): Promise<AdminUserGamificationModel> {
    return this.service.gamification(userId);
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersAccountsManage)
  async setAdminUserPassword(
    @AuthUser() actor: AuthenticatedUser,
    @Args('userId', { type: () => ID }) userId: string,
    @Args('input') input: SetAdminUserPasswordInput,
  ): Promise<boolean> {
    await this.service.setPassword(actor.id, userId, input.password);
    return true;
  }

  @RequireAdminOperation()
  @Mutation(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersAccountsManage)
  async changeAdminUserEmail(
    @AuthUser() actor: AuthenticatedUser,
    @Args('userId', { type: () => ID }) userId: string,
    @Args('input') input: ChangeAdminUserEmailInput,
  ): Promise<boolean> {
    await this.service.changeEmail(actor.id, userId, input.email);
    return true;
  }
}
