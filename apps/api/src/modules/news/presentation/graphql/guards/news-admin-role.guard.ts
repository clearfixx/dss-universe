/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Presentation
 * 📄 File: apps/api/src/modules/news/presentation/graphql/guards/news-admin-role.guard.ts
 *
 * 🎯 Purpose:
 * Command Deck (admin area) News operations: only the admin or owner role may
 * call them, in addition to the operation's own permission.
 *
 * ⚠️ Important:
 * Mirrors AdminCommandDeckResolver: role names are compared case-insensitively.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { AuthenticatedUser } from '@api/core/auth';

const ADMIN_ROLES = ['admin', 'owner'];

@Injectable()
export class NewsAdminRoleGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const { req } = GqlExecutionContext.create(context).getContext<{
      req: { user?: AuthenticatedUser };
    }>();
    const roles = (req.user?.roles ?? []).map((role) => role.toLowerCase());
    if (!ADMIN_ROLES.some((role) => roles.includes(role))) {
      throw new ForbiddenException('Administrative role is required.');
    }
    return true;
  }
}
