/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.guard.ts
 *
 * Purpose: Requires a valid administrative elevation for the request's
 * Session.id. Runs after JwtAuthGuard and before PermissionsGuard. It never
 * updates activity: that happens in AdminActivityInterceptor only after the
 * operation succeeded (AS-03).
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';

import type { AuthenticatedUser } from '@api/core/auth';

import {
  AdminElevationError,
  toAdminElevationGraphQLError,
} from './admin-elevation.errors';
import { AdminElevationService } from './admin-elevation.service';

type RequestWithUser = { user?: AuthenticatedUser };

@Injectable()
export class AdminElevationGuard implements CanActivate {
  constructor(private readonly elevation: AdminElevationService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = this.requestOf(context);
    const user = request.user;
    if (!user?.id || !user.sessionId) {
      throw toAdminElevationGraphQLError(
        new AdminElevationError('UNAUTHENTICATED'),
      );
    }

    try {
      await this.elevation.assertElevated({
        userId: user.id,
        sessionId: user.sessionId,
      });
    } catch (failure) {
      throw toAdminElevationGraphQLError(failure);
    }
    return true;
  }

  private requestOf(context: ExecutionContext): RequestWithUser {
    if (context.getType<string>() === 'graphql') {
      return GqlExecutionContext.create(context).getContext<{
        req: RequestWithUser;
      }>().req;
    }
    return context.switchToHttp().getRequest<RequestWithUser>();
  }
}
