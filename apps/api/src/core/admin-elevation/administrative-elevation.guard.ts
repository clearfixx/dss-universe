/**
 * 📄 File: apps/api/src/core/admin-elevation/administrative-elevation.guard.ts
 *
 * Purpose: Elevation for global management performed by administrators, while
 * moderators keep the permission-based path they already have.
 *
 * • an admin or owner must hold an elevated session and a valid CSRF token;
 * • any other actor passes through unchanged; the operation's permission guard
 *   (PermissionsGuard) still decides, so existing moderator powers are kept.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { ADMIN_ELIGIBLE_ROLES } from './admin-access.policy';
import { AdminCsrfGuard } from './admin-csrf.guard';
import { AdminElevationGuard } from './admin-elevation.guard';
import { AdminElevationService } from './admin-elevation.service';
import { requestOf } from './guard-context';

@Injectable()
export class AdministrativeElevationGuard implements CanActivate {
  private readonly elevationGuard: AdminElevationGuard;
  private readonly csrfGuard: AdminCsrfGuard;

  constructor(elevation: AdminElevationService) {
    this.elevationGuard = new AdminElevationGuard(elevation);
    this.csrfGuard = new AdminCsrfGuard(elevation);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const user = requestOf(context).user;
    const roles = (user?.roles ?? []).map((role) => role.toLowerCase());
    const administrative = ADMIN_ELIGIBLE_ROLES.some((role) =>
      roles.includes(role),
    );
    if (!administrative) {
      return true;
    }
    await this.elevationGuard.canActivate(context);
    return this.csrfGuard.canActivate(context);
  }
}
