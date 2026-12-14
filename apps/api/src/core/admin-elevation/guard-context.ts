/**
 * 📄 File: apps/api/src/core/admin-elevation/guard-context.ts
 *
 * Purpose: Reads the trusted request and builds denials for both transports.
 * GraphQL denials carry extensions.code; REST denials carry the same code in
 * the response body. No client header or body decides identity here.
 */

import {
  HttpException,
  HttpStatus,
  type ExecutionContext,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { GraphQLError } from 'graphql';

export type GuardRequest = {
  method?: string;
  headers?: Record<string, string | string[] | undefined>;
  ip?: string;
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

const HTTP_STATUS: Readonly<Record<string, number>> = {
  UNAUTHENTICATED: HttpStatus.UNAUTHORIZED,
  SERVICE_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
};

/** Builds the transport-appropriate denial. The message is fixed, never a secret. */
export function denial(
  context: ExecutionContext,
  code: string,
  message: string,
): Error {
  if (context.getType<string>() === 'graphql') {
    return new GraphQLError(message, { extensions: { code } });
  }
  return new HttpException(
    { code, message },
    HTTP_STATUS[code] ?? HttpStatus.FORBIDDEN,
  );
}

/**
 * Network client of a denied request, as the audit expects it. The raw IP and
 * User-Agent are passed in memory only; the elevation service masks them before
 * anything is stored (see admin-audit-privacy.ts).
 */
export function clientOf(request: GuardRequest): {
  ipAddress?: string;
  userAgent?: string;
} {
  const userAgent = request.headers?.['user-agent'];
  return {
    ipAddress: request.ip,
    userAgent: typeof userAgent === 'string' ? userAgent : undefined,
  };
}
