/**
 * 📄 File: apps/api/src/core/admin-elevation/guard-context.ts
 *
 * Purpose: Reads the request from either a GraphQL or an HTTP execution context.
 * The request object is the trusted server-side one; no client header or body
 * decides identity here.
 */

import type { ExecutionContext } from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';

export type GuardRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  user?: {
    id: string;
    sessionId: string;
    roles: string[];
    permissions: string[];
  };
  adminElevation?: {
    elevationId: string;
    userId: string;
    sessionId: string;
  };
  ip?: string;
};

export function requestOf(context: ExecutionContext): GuardRequest {
  if (context.getType<string>() === 'graphql') {
    return GqlExecutionContext.create(context).getContext<{
      req: GuardRequest;
    }>().req;
  }
  return context.switchToHttp().getRequest<GuardRequest>();
}

export function headerOf(
  request: GuardRequest,
  name: string,
): string | undefined {
  const value = request.headers?.[name];
  return typeof value === 'string' ? value : undefined;
}
