/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-operation.decorator.ts
 *
 * Purpose: Marks an administrative operation (GraphQL mutation or REST write).
 * The operation then requires, in this order: a main session, administrative
 * eligibility, a live elevation bound to that session, and a valid session-bound
 * CSRF token. Successful operations record activity for the elevation that
 * authorised them.
 *
 * Place it above the route decorator. It must run after JwtAuthGuard, which
 * populates request.user, so the route's own guards (JwtAuthGuard) come first
 * in the metadata.
 */

import { applyDecorators, UseGuards, UseInterceptors } from '@nestjs/common';

import { AdminActivityInterceptor } from './admin-activity.interceptor';
import { AdminCsrfGuard } from './admin-csrf.guard';
import { AdminEligibilityGuard } from './admin-eligibility.guard';
import { AdminElevationGuard } from './admin-elevation.guard';
import { AdministrativeElevationGuard } from './administrative-elevation.guard';

export function RequireAdminOperation() {
  return applyDecorators(
    UseGuards(AdminEligibilityGuard, AdminElevationGuard, AdminCsrfGuard),
    UseInterceptors(AdminActivityInterceptor),
  );
}

/**
 * Elevation for global management: administrators need an elevated session and
 * a CSRF token; other roles keep their permission-based path. Use it only where
 * the operation is global administration and a moderator permission exists.
 */
export function RequireAdministrativeElevation() {
  return applyDecorators(
    UseGuards(AdministrativeElevationGuard),
    UseInterceptors(AdminActivityInterceptor),
  );
}
