/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Core GraphQL
 * 📄 File: apps/api/src/core/graphql/errors/graphql-error.formatter.ts
 *
 * 🎯 Purpose:
 * Produces stable GraphQL errors without leaking internal implementation details.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import type { GraphQLFormattedError } from 'graphql';

type OriginalError = {
  message?: string;
  statusCode?: number;
  /** The one extra field clients receive: see Auth's banned-login failure. */
  banTicket?: unknown;
};

/**
 * Revision conflict (LOC-04F): the only extra fields a CONFLICT may carry.
 * Allowlisted, so nothing else from an error ever reaches a client.
 */
function revisionConflictFields(
  code: string,
  value: unknown,
): Record<string, unknown> {
  if (code !== 'CONFLICT' || !value || typeof value !== 'object') return {};
  const source = value as Record<string, unknown>;
  return {
    reason: source.reason,
    expectedVersion: source.expectedVersion,
    currentVersion: source.currentVersion,
    currentGenerationId: source.currentGenerationId,
    expectedSourceVersion: source.expectedSourceVersion,
    currentSourceVersion: source.currentSourceVersion,
  };
}

const STATUS_CODES: Record<number, string> = {
  400: 'BAD_USER_INPUT',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'RATE_LIMITED',
};

export function formatGraphqlError(
  error: GraphQLFormattedError,
): GraphQLFormattedError {
  const original = error.extensions?.originalError as OriginalError | undefined;
  const statusCode = original?.statusCode;
  const code =
    (statusCode ? STATUS_CODES[statusCode] : undefined) ??
    (typeof error.extensions?.code === 'string'
      ? error.extensions.code
      : 'INTERNAL_SERVER_ERROR');
  const isInternal = code === 'INTERNAL_SERVER_ERROR';

  return {
    message:
      isInternal && process.env.NODE_ENV === 'production'
        ? 'An unexpected error occurred.'
        : (original?.message ?? error.message),
    locations: error.locations,
    path: error.path,
    extensions: {
      code,
      ...(statusCode ? { statusCode } : {}),
      ...(typeof original?.banTicket === 'string'
        ? { banTicket: original.banTicket }
        : {}),
      ...revisionConflictFields(code, error.extensions?.revisionConflict),
    },
  };
}
