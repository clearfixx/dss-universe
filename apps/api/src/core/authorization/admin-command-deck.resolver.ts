import { ForbiddenException, UseGuards } from '@nestjs/common';
import { Query, Resolver } from '@nestjs/graphql';

import { isAdministrativeEligible } from '@api/core/admin-elevation/admin-access.policy';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { RequirePermissions } from './decorators/require-permissions.decorator';
import { Permission } from './enums/permission.registry';
import { PermissionsGuard } from './guards/permissions.guard';

/**
 * Entry probe for the Command Deck. It answers "may this user enter the admin
 * area", not "is the session elevated". Elevation is reported separately by
 * adminElevationStatus, so this probe never exposes elevation state.
 *
 * Eligibility uses the same shared policy as every administrative guard
 * (isAdministrativeEligible): AdminCommandDeckAccess AND an admin or owner
 * role. A permission granted directly to a regular user is refused (see
 * appearance-transport e2e). The probe returns only a boolean.
 */
@Resolver()
export class AdminCommandDeckResolver {
  @Query(() => Boolean)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @RequirePermissions(Permission.AdminCommandDeckAccess)
  adminCommandDeckAccess(@AuthUser() user: AuthenticatedUser): boolean {
    if (!isAdministrativeEligible(user.roles, user.permissions)) {
      throw new ForbiddenException('Administrative role is required.');
    }
    return true;
  }
}
