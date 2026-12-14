/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-activity.interceptor.ts
 *
 * Purpose: Records administrative activity only after the operation succeeded,
 * and only for the elevation that authorised it (fencing). Failed, rejected or
 * unauthorised operations never extend an elevation (AS-03). A failed activity
 * write leaves the idle timer unchanged (fail closed).
 */

import {
  Injectable,
  Logger,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { Observable, switchMap } from 'rxjs';

import { requestOf } from './guard-context';
import { AdminElevationService } from './admin-elevation.service';

@Injectable()
export class AdminActivityInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AdminActivityInterceptor.name);

  constructor(private readonly elevation: AdminElevationService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = requestOf(context);
    return next.handle().pipe(
      switchMap(async (result: unknown) => {
        const ref = request.adminElevation;
        if (ref) {
          try {
            await this.elevation.recordActivity(ref);
          } catch {
            this.logger.warn('Administrative activity could not be recorded');
          }
        }
        return result;
      }),
    );
  }
}
