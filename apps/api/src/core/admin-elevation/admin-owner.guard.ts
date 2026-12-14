/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-owner.guard.ts
 *
 * Purpose: Owner-only gate (AS-08). Reading the administrative audit is an
 * Owner right by default. The check uses the Owner role, not a permission, so
 * a permission granted to an administrator does not open the audit.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';

import { denial, requestOf } from './guard-context';

@Injectable()
export class AdminOwnerGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const user = requestOf(context).user;
    const isOwner = (user?.roles ?? []).some(
      (role) => role.toLowerCase() === 'owner',
    );
    if (isOwner) {
      return true;
    }
    throw denial(context, 'FORBIDDEN', 'Owner role is required.');
  }
}
