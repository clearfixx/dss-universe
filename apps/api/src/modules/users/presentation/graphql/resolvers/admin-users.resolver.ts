/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/presentation/graphql/resolvers/admin-users.resolver.ts
 *
 * 🎯 Purpose:
 * Command Deck › Користувачі: list, account detail, account edit and the
 * account audit log.
 *
 * ⚠️ Important:
 * The list and detail need users.read. Edit and the audit log need
 * users.accounts.manage (administrators only). Bans and read-only sanctions
 * are separate mutations in the moderation module.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { RequireAdminOperation } from '@api/core/admin-elevation/admin-operation.decorator';
import { UseGuards } from '@nestjs/common';
import { Args, ID, Mutation, Query, Resolver } from '@nestjs/graphql';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import {
  Permission,
  PermissionsGuard,
  RequirePermissions,
} from '@api/core/authorization';

import { AdminUsersService } from '../../../application/services/admin-users.service';
import { UpdateAdminUserInput } from '../inputs/update-admin-user.input';
import { UsersPageInput } from '../inputs/users-page.input';
import {
  AdminAuditPageModel,
  AdminUserDetailModel,
  AdminUsersPageModel,
} from '../models/admin-users-page.model';

@Resolver()
export class AdminUsersResolver {
  constructor(private readonly service: AdminUsersService) {}

  @Query(() => AdminUsersPageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersRead)
  adminUsers(
    @Args('pagination', { nullable: true }) pagination?: UsersPageInput,
  ): Promise<AdminUsersPageModel> {
    return this.service.list(pagination);
  }

  @Query(() => AdminUserDetailModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersRead)
  adminUser(
    @Args('id', { type: () => ID }) id: string,
  ): Promise<AdminUserDetailModel> {
    return this.service.get(id);
  }

  @Query(() => AdminAuditPageModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersAccountsManage)
  adminUserAuditLog(
    @Args('userId', { type: () => ID }) userId: string,
    @Args('pagination', { nullable: true }) pagination?: UsersPageInput,
  ): Promise<AdminAuditPageModel> {
    return this.service.auditLog(userId, pagination);
  }

  @RequireAdminOperation()
  @Mutation(() => AdminUserDetailModel)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.UsersAccountsManage)
  updateAdminUser(
    @AuthUser() actor: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
    @Args('input') input: UpdateAdminUserInput,
  ): Promise<AdminUserDetailModel> {
    return this.service.update(actor.id, id, input);
  }
}
