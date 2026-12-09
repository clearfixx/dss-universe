/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/domain/localization.rules.ts
 *
 * 🎯 Purpose:
 * Pure rules of the localization registry: error codes, source fingerprints,
 * activation policy and the administration gate.
 *
 * ⚠️ Important:
 * Administration stays disabled until the Admin Session Boundary is ready.
 * The gate is server-side; the UI cannot bypass it.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { createHash } from 'node:crypto';
import { DEFAULT_LOCALE } from '@dss/localization';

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

export function sourceFingerprint(source: string): string {
  return createHash('sha256').update(source, 'utf8').digest('hex');
}

/** Namespace is the first key segment: `news.feed.title` -> `news`. */
export function namespaceOf(key: string): string {
  return key.split('.')[0] ?? key;
}

export function isAdministrationEnabled(): boolean {
  return process.env.LOCALIZATION_ADMIN_ENABLED === 'true';
}

export const ADMINISTRATION_DISABLED_MESSAGE =
  'Localization administration is disabled until the admin session boundary is ready.';

export const NON_UK_ACTIVATION_BLOCKED_MESSAGE =
  'Only Ukrainian can be active. Other languages stay disabled until locale-aware fallback (LOC-09) and the extraction check (LOC-10) are complete.';

export function isPrimaryLanguage(code: string): boolean {
  return code.toLowerCase() === DEFAULT_LOCALE;
}

export function assertAdministrationAllowed(
  actor: LocalizationActor,
  permission: string,
): void {
  if (!isAdministrationEnabled())
    throw new LocalizationError(
      'ACCESS_DENIED',
      ADMINISTRATION_DISABLED_MESSAGE,
    );
  if (!actor.permissions.includes(permission))
    throw new LocalizationError(
      'ACCESS_DENIED',
      'You do not have permission to manage localization.',
    );
}
