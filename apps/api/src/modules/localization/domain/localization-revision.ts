/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/domain/localization-revision.ts
 *
 * 🎯 Purpose:
 * Pure optimistic-concurrency rules (LOC-04F). The authoritative check is the
 * compare-and-set in the repository (UPDATE/DELETE ... WHERE id AND revision);
 * these helpers only classify a failed check into a stable CONFLICT reason.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  LocalizationError,
  type ExpectedRevision,
  type RevisionConflictDetails,
} from './localization.rules';

/** A record as it exists now: immutable row id and current revision, or absent. */
export type RevisionState = { id: string; revision: number } | null;

/** Builds the CONFLICT error for a rejected concurrency precondition. */
export function staleConflict(
  current: RevisionState,
  expected: ExpectedRevision | null,
): LocalizationError {
  const details: RevisionConflictDetails = {
    reason: 'STALE_VERSION',
    expectedVersion: expected?.version ?? null,
    currentVersion: current?.revision ?? null,
    currentGenerationId: current?.id ?? null,
  };
  if (current === null) {
    details.reason = 'RECORD_DELETED';
    return new LocalizationError(
      'CONFLICT',
      'The record was deleted or never existed for this token.',
      details,
    );
  }
  if (expected === null) {
    details.reason = 'ALREADY_EXISTS';
    return new LocalizationError(
      'CONFLICT',
      'The record already exists. Load it and send its current version.',
      details,
    );
  }
  if (expected.generationId !== current.id) {
    details.reason = 'GENERATION_CHANGED';
    return new LocalizationError(
      'CONFLICT',
      'The record was recreated; the token belongs to an earlier generation.',
      details,
    );
  }
  return new LocalizationError(
    'CONFLICT',
    'The record changed since it was loaded. Reload it and retry with the new version.',
    details,
  );
}

/**
 * Early, cheap rejection before any write. It is not the concurrency control:
 * the conditional write repeats the check atomically in the database.
 */
export function assertRevision(
  current: { id: string; revision: number },
  expected: ExpectedRevision,
): void {
  if (
    current.id !== expected.generationId ||
    current.revision !== expected.version
  )
    throw staleConflict(current, expected);
}

export function revisionOf(row: { id: string; revision: number }): {
  id: string;
  revision: number;
} {
  return { id: row.id, revision: row.revision };
}
