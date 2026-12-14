/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-eligibility.guard.ts
 *
 * Purpose: The single eligibility gate for administrative operations (LOC-04E,
 * finding 4). Eligibility = AdminCommandDeckAccess + admin/owner role. Elevation
 * is a separate guard. Denied requests are audited without payload.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { isAdministrativeEligible } from './admin-access.policy';
import { AdminElevationService } from './admin-elevation.service';
import { clientOf, denial, requestOf } from './guard-context';

@Injectable()
export class AdminEligibilityGuard implements CanActivate {
  constructor(private readonly elevation: AdminElevationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = requestOf(context);
    const user = request.user;
    if (!user?.id || !user.sessionId) {
      throw denial(
        context,
        'UNAUTHENTICATED',
        'Main session is missing or invalid.',
      );
    }
    if (isAdministrativeEligible(user.roles, user.permissions)) {
      return true;
    }
    await this.elevation.recordDeniedOperation(
      { userId: user.id, sessionId: user.sessionId },
      'FORBIDDEN',
      clientOf(request),
    );
    throw denial(
      context,
      'FORBIDDEN',
      'Administrative access is not allowed for this request.',
    );
  }
}
