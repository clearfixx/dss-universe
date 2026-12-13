/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-csrf.guard.ts
 *
 * Purpose: Shared CSRF defence for administrative mutations (AS-05, LOC-04E
 * remediation). Requirements, all enforced:
 * • a valid session-bound CSRF token in the x-dss-admin-csrf header, checked
 *   against the trusted main session (missing, malformed, expired, forged or
 *   another session's token is refused);
 * • an Origin header, when present, must be an allowed web origin (WEB_ORIGINS);
 *   the absence of Origin does NOT relax the token requirement, because the web
 *   tier forwards bearer requests without Origin.
 * Host and forwarded headers are never trusted. No token or secret is logged.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { GraphQLError } from 'graphql';

import { ADMIN_CSRF_HEADER, verifyAdminCsrfToken } from './admin-csrf';
import { headerOf, requestOf } from './guard-context';
import { AdminElevationService } from './admin-elevation.service';

@Injectable()
export class AdminCsrfGuard implements CanActivate {
  constructor(private readonly elevation: AdminElevationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = requestOf(context);
    const user = request.user;
    if (!user?.id || !user.sessionId) {
      throw new GraphQLError('Main session is missing or invalid.', {
        extensions: { code: 'UNAUTHENTICATED' },
      });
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
      { ipAddress: request.ip },
    );
    throw new GraphQLError('Administrative request rejected.', {
      extensions: { code: 'FORBIDDEN' },
    });
  }

  private allowedOrigins(): string[] {
    return (process.env.WEB_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }
}
