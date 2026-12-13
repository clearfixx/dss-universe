/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-eligibility.guard.ts
 *
 * Purpose: The single eligibility gate for administrative resolvers (LOC-04E
 * remediation, finding 4). Eligibility = AdminCommandDeckAccess + admin/owner
 * role. Elevation is NOT checked here; it is a separate guard. Denied requests
 * are audited without payload.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';

import { isAdministrativeEligible } from './admin-access.policy';
import { requestOf } from './guard-context';
import { AdminElevationService } from './admin-elevation.service';

@Injectable()
export class AdminEligibilityGuard implements CanActivate {
  constructor(private readonly elevation: AdminElevationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = requestOf(context);
    const user = request.user;
    if (!user?.id || !user.sessionId) {
      throw new GraphQLError('Main session is missing or invalid.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
    }
    if (isAdministrativeEligible(user.roles, user.permissions)) {
      return true;
    }
    await this.elevation.recordDeniedOperation(
      { userId: user.id, sessionId: user.sessionId },
      'FORBIDDEN',
      { ipAddress: request.ip },
    );
    throw new GraphQLError(
      'Administrative access is not allowed for this request.',
      {
        extensions: { code: 'FORBIDDEN' },
      },
    );
  }
}
