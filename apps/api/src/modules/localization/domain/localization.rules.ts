/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/domain/localization.rules.ts
 *
 * 🎯 Purpose:
 * Pure rules of the localization registry: error codes, source fingerprints,
 * namespace derivation and the permission check used behind the admin session
 * boundary.
 *
 * ⚠️ Important:
 * There is no environment switch that opens administration. Every
 * administrative operation goes through `AdminSessionBoundary`; the default
 * implementation denies everything until the Command Deck session boundary
 * exists.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createHash } from 'node:crypto';

export type LocalizationErrorCode =
  | 'ACCESS_DENIED'
  | 'NOT_FOUND'
  | 'INVALID_INPUT'
  | 'CONFLICT';

export class LocalizationError extends Error {
  constructor(
    readonly code: LocalizationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'LocalizationError';
  }
}

export type LocalizationActor = {
  id: string;
  permissions: readonly string[];
};

/**
 * Server-side administrative session boundary. Implementations decide whether
 * the actor holds an elevated administrative session and then check the
 * permission. Throwing `LocalizationError('ACCESS_DENIED')` denies the call.
 */
export interface AdminSessionBoundary {
  require(actor: LocalizationActor, permission: string): Promise<void>;
}

export const ADMIN_SESSION_BOUNDARY = Symbol('ADMIN_SESSION_BOUNDARY');

export const ADMIN_BOUNDARY_NOT_READY_MESSAGE =
  'Localization administration requires an administrative session. The session boundary is not available yet.';

export function assertPermission(
  actor: LocalizationActor,
  permission: string,
): void {
  if (!actor.permissions.includes(permission))
    throw new LocalizationError(
      'ACCESS_DENIED',
      'You do not have permission to manage localization.',
    );
}

export function sourceFingerprint(source: string): string {
  return createHash('sha256').update(source, 'utf8').digest('hex');
}

/** Namespace is the first key segment: `news.feed.title` -> `news`. */
export function namespaceOf(key: string): string {
  return key.split('.')[0] ?? key;
}

export const NON_UK_ACTIVATION_BLOCKED_MESSAGE =
  'Only Ukrainian can be active. Other languages stay disabled until locale-aware fallback (LOC-09) and the extraction check (LOC-10) are complete.';

export const LANGUAGE_DELETION_BLOCKED_MESSAGE =
  'Language deletion is blocked until News and Research store language references as foreign keys. A concurrent content write could otherwise race the dependency check.';
