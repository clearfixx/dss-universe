/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-activity.interceptor.ts
 *
 * Purpose: Records administrative activity only after the operation succeeded.
 * Failed, rejected or unauthorised operations never extend an elevation
 * (AS-03). Activity is recorded per operation, not by clients, so a
 * client-supplied "active" flag is never trusted.
 */

import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Observable, switchMap } from 'rxjs';

import type { AuthenticatedUser } from '@api/core/auth';

import { AdminElevationService } from './admin-elevation.service';

type RequestWithUser = { user?: AuthenticatedUser };

@Injectable()
export class AdminActivityInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AdminActivityInterceptor.name);

  constructor(private readonly elevation: AdminElevationService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const user = this.userOf(context);
    return next.handle().pipe(
      switchMap(async (result: unknown) => {
        if (user?.id && user.sessionId) {
          try {
            await this.elevation.recordActivity({
              userId: user.id,
              sessionId: user.sessionId,
            });
          } catch {
            // The operation already succeeded. A failed activity write only
            // leaves the idle timer as it was, which is fail-closed.
            this.logger.warn('Administrative activity could not be recorded');
          }
        }
        return result;
      }),
    );
  }

  private userOf(context: ExecutionContext): AuthenticatedUser | undefined {
    const request =
      context.getType<string>() === 'graphql'
        ? GqlExecutionContext.create(context).getContext<{
            req: RequestWithUser;
          }>().req
        : context.switchToHttp().getRequest<RequestWithUser>();
    return request.user;
  }
}
