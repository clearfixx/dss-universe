/**
 * 📄 File: apps/api/src/core/admin-elevation/same-origin.guard.ts
 *
 * Purpose: Shared CSRF defence for cookie-authenticated state-changing requests
 * (AS-05). A request that carries cookies and changes state must come from an
 * allowed web origin. Bearer-only requests cannot be forged cross-site by the
 * browser, so they are not affected.
 *
 * Allowed origins come only from the WEB_ORIGINS configuration. Host and
 * forwarded headers are never trusted to build the expected origin.
 */

import {
  Injectable,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';

const STATE_CHANGING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

type HeaderRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
};

@Injectable()
export class SameOriginGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const request = this.requestOf(context);
    if (!STATE_CHANGING.has((request.method ?? 'GET').toUpperCase())) {
      return true;
    }
    if (!this.hasCookie(request)) {
      return true;
    }
    if (!this.originAllowed(request)) {
      throw new GraphQLError('Cross-origin administrative request rejected.', {
        extensions: { code: 'FORBIDDEN' },
      });
    }
    return true;
  }

  private originAllowed(request: HeaderRequest): boolean {
    const origin = this.header(request, 'origin');
    if (!origin) {
      return false;
    }
    return this.allowedOrigins().includes(origin);
  }

  private allowedOrigins(): string[] {
    return (process.env.WEB_ORIGINS ?? 'http://localhost:3000')
      .split(',')
      .map((value) => value.trim())
      .filter((value) => value.length > 0);
  }

  private hasCookie(request: HeaderRequest): boolean {
    const cookie = this.header(request, 'cookie');
    return typeof cookie === 'string' && cookie.length > 0;
  }

  private header(request: HeaderRequest, name: string): string | undefined {
    const value = request.headers?.[name];
    return typeof value === 'string' ? value : undefined;
  }

  private requestOf(context: ExecutionContext): HeaderRequest {
    if (context.getType<string>() === 'graphql') {
      return GqlExecutionContext.create(context).getContext<{
        req: HeaderRequest;
      }>().req;
    }
    return context.switchToHttp().getRequest<HeaderRequest>();
  }
}
