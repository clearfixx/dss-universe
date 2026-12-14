/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.guard.ts
 *
 * Purpose: Requires a valid administrative elevation for the request's
 * Session.id and binds the operation to that elevation (fencing token). The
 * identity is stored on the trusted request; the interceptor passes it to the
 * activity update, so a stale operation cannot extend a newer elevation.
 * Never updates activity itself (AS-03).
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { clientOf, denial, requestOf } from './guard-context';
import { AdminElevationError } from './admin-elevation.errors';
import { AdminElevationService } from './admin-elevation.service';

const ELEVATION_MESSAGE =
  'An administrative elevation is required for this operation.';

@Injectable()
export class AdminElevationGuard implements CanActivate {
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
    const subject = { userId: user.id, sessionId: user.sessionId };
    try {
      const ref = await this.elevation.assertElevated(subject);
      request.adminElevation = {
        elevationId: ref.elevationId,
        userId: ref.userId,
        sessionId: ref.sessionId,
      };
      return true;
    } catch (failure) {
      await this.elevation
        .recordDeniedOperation(subject, 'ADMIN_ELEVATION_REQUIRED', {
          ...clientOf(request),
        })
        .catch(() => undefined);
      const code =
        failure instanceof AdminElevationError
          ? failure.code
          : 'SERVICE_UNAVAILABLE';
      throw denial(context, code, ELEVATION_MESSAGE);
    }
  }
}
