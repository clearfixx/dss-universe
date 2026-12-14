/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.errors.ts
 *
 * Purpose: Distinct, fail-closed error codes for administrative elevation
 * (Admin Session Policy v1.0, error differentiation table). Messages never
 * contain passwords, tokens, hashes or account-existence hints.
 */

import { GraphQLError } from 'graphql';

export const ADMIN_ELEVATION_ERROR_CODES = [
  'UNAUTHENTICATED',
  'ADMIN_ELEVATION_REQUIRED',
  'FORBIDDEN',
  'INVALID_PASSWORD',
  'RATE_LIMITED',
  'SERVICE_UNAVAILABLE',
] as const;

export type AdminElevationErrorCode =
  (typeof ADMIN_ELEVATION_ERROR_CODES)[number];

const MESSAGES: Record<AdminElevationErrorCode, string> = {
  UNAUTHENTICATED: 'Main session is missing or invalid.',
  ADMIN_ELEVATION_REQUIRED: 'Administrative confirmation is required.',
  FORBIDDEN: 'Administrative access is not allowed for this request.',
  INVALID_PASSWORD: 'The password could not be confirmed.',
  RATE_LIMITED: 'Too many attempts. Try again later.',
  SERVICE_UNAVAILABLE:
    'Administrative confirmation is temporarily unavailable.',
};

export class AdminElevationError extends Error {
  constructor(readonly code: AdminElevationErrorCode) {
    super(MESSAGES[code]);
    this.name = 'AdminElevationError';
  }
}

/** Converts any failure into a GraphQL error with a stable `code` extension. */
export function toAdminElevationGraphQLError(failure: unknown): GraphQLError {
  if (failure instanceof AdminElevationError) {
    return new GraphQLError(failure.message, {
      extensions: { code: failure.code },
    });
  }
  // Unknown infrastructure failures stay closed without exposing details and
  // without revoking the valid main session.
  return new GraphQLError(MESSAGES.SERVICE_UNAVAILABLE, {
    extensions: { code: 'SERVICE_UNAVAILABLE' },
  });
}
