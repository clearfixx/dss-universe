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

/**
 * Optimistic concurrency token of one existing record (LOC-04F). `version` is
 * the row revision the editor read; `generationId` is the immutable row id, so
 * a deleted and recreated record never matches an old token (ABA).
 */
export type ExpectedRevision = {
  version: number;
  generationId: string;
};

export type RevisionConflictReason =
  | 'STALE_VERSION'
  | 'GENERATION_CHANGED'
  | 'RECORD_DELETED'
  | 'ALREADY_EXISTS'
  | 'SOURCE_CHANGED'
  | 'KEY_RETIRED';

/** Safe to show a permitted administrator: no values, only versions and identities. */
export type RevisionConflictDetails = {
  reason: RevisionConflictReason;
  expectedVersion: number | null;
  currentVersion: number | null;
  currentGenerationId: string | null;
  /** Source precondition of a translation save (SOURCE_CHANGED only). */
  expectedSourceVersion?: number | null;
  currentSourceVersion?: number | null;
};

export class LocalizationError extends Error {
  constructor(
    readonly code: LocalizationErrorCode,
    message: string,
    readonly details?: RevisionConflictDetails,
  ) {
    super(message);
    this.name = 'LocalizationError';
  }
}

export type LocalizationActor = {
  id: string;
  permissions: readonly string[];
  /**
   * Trusted main session id from the server-side auth context (never client
   * input). Required by the administrative session boundary (LOC-04E).
   */
  sessionId?: string;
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

/**
 * A translation is fresh only when it was written against the current source
 * revision. Comparing the fingerprint alone is not enough: A -> B -> A returns
 * to the same fingerprint, but the source revision has moved on, so the
 * translation must be reviewed again.
 */
export function isTranslationFresh(
  translation: { sourceHash: string; sourceVersion: number },
  key: { sourceHash: string; sourceVersion: number },
): boolean {
  return (
    translation.sourceHash === key.sourceHash &&
    translation.sourceVersion === key.sourceVersion
  );
}

/**
 * Message keys are nested objects in the catalog. `a.b` and `a.b.c` cannot
 * coexist, so a key collides with any existing key that is a dotted prefix of
 * it or that it is a dotted prefix of. Retired keys count as existing.
 */
export function findKeyPrefixCollision(
  candidate: string,
  existing: readonly string[],
): string | null {
  for (const key of existing) {
    if (key === candidate) continue;
    if (candidate.startsWith(`${key}.`) || key.startsWith(`${candidate}.`))
      return key;
  }
  return null;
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

export const UKRAINIAN_RENAME_BLOCKED_MESSAGE =
  'Ukrainian is the source language and its name is fixed.';

export const LANGUAGE_DELETION_BLOCKED_MESSAGE =
  'Language deletion is blocked until News and Research store language references as foreign keys. A concurrent content write could otherwise race the dependency check.';
