/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-csrf.guard.ts
 *
 * Purpose: Shared CSRF defence for administrative operations (AS-05). Both must
 * hold: a valid session-bound token in x-dss-admin-csrf, and an allowed Origin
 * when Origin is present (WEB_ORIGINS). The absence of Origin does not relax the
 * token requirement, because the web tier forwards bearer requests without it.
 * Host and forwarded headers are never trusted. No token is logged.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { ADMIN_CSRF_HEADER, verifyAdminCsrfToken } from './admin-csrf';
import { AdminElevationService } from './admin-elevation.service';
import { clientOf, denial, headerOf, requestOf } from './guard-context';

@Injectable()
export class AdminCsrfGuard implements CanActivate {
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

    const origin = headerOf(request, 'origin');
    const originAllowed =
      origin === undefined || this.allowedOrigins().includes(origin);
    const tokenValid = verifyAdminCsrfToken(
      headerOf(request, ADMIN_CSRF_HEADER),
      user.sessionId,
      new Date(),
    );

    if (originAllowed && tokenValid) {
      return true;
    }
    await this.elevation.recordDeniedOperation(
      { userId: user.id, sessionId: user.sessionId },
      'FORBIDDEN',
      clientOf(request),
    );
    throw denial(context, 'FORBIDDEN', 'Administrative request rejected.');
  }

  private allowedOrigins(): string[] {
    return (process.env.WEB_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }
}
