/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/system-key-sync.ts
 *
 * 🎯 Purpose:
 * Trusted, idempotent synchronization of bundled system keys into the
 * registry. Used by the database seed (bootstrap and release upgrades), never by
 * an HTTP request.
 *
 * ⚠️ Important:
 * • One transaction, guarded by an advisory lock: concurrent runs serialize.
 * • Never deletes keys or translations. A removed system key is retired.
 * • Translations are never rewritten here; a changed source makes them stale.
 * • Rerunning on an unchanged bundle changes nothing and does not bump the
 *   catalog version.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TransactionClient } from '@api/core/database';
import type { AuditWriterService } from '@api/core/audit';
import { isValidMessageKey, validateSourceMessage } from '@dss/localization';
import {
  LocalizationError,
  namespaceOf,
  sourceFingerprint,
} from '../domain/localization.rules';
import { bumpCatalogVersion } from './catalog-version';

export type SystemSyncResult = {
  created: number;
  updated: number;
  retired: number;
  restored: number;
};

export const SYSTEM_SYNC_ACTOR_ID = 'seed:localization-keys';

export async function syncSystemKeys(
  tx: TransactionClient,
  audit: AuditWriterService,
  bundle: Readonly<Record<string, string>>,
): Promise<SystemSyncResult> {
  const entries = Object.entries(bundle).map(([key, source]) => {
    const candidate: unknown = key;
    if (!isValidMessageKey(candidate))
      throw new LocalizationError(
        'INVALID_INPUT',
        `Invalid bundled key: ${key}`,
      );
    const check = validateSourceMessage(source);
    if (!check.ok)
      throw new LocalizationError('INVALID_INPUT', `${key}: ${check.reason}`);
    return { key, source, fingerprint: sourceFingerprint(source) };
  });

  // Serialize concurrent bootstrap/release runs. Released automatically at commit.
  await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext('localization.system-keys-sync'))`;

  const existing = await tx.localizationKey.findMany();
  const byKey = new Map(existing.map((row) => [row.key, row]));
  const result: SystemSyncResult = {
    created: 0,
    updated: 0,
    retired: 0,
    restored: 0,
  };

  for (const entry of entries) {
    const row = byKey.get(entry.key);
    if (!row) {
      await tx.localizationKey.create({
        data: {
          key: entry.key,
          namespace: namespaceOf(entry.key),
          origin: 'SYSTEM',
          sourceUk: entry.source,
          sourceHash: entry.fingerprint,
          sourceVersion: 1,
          systemSourceHash: entry.fingerprint,
        },
      });
      result.created += 1;
      continue;
    }
    if (row.origin !== 'SYSTEM')
      throw new LocalizationError(
        'CONFLICT',
        `Key ${entry.key} exists as a custom key.`,
      );
    if (row.systemSourceHash === entry.fingerprint && row.retiredAt === null)
      continue;
    const sourceChanged = row.sourceHash !== entry.fingerprint;
    await tx.localizationKey.update({
      where: { id: row.id },
      data: {
        sourceUk: entry.source,
        sourceHash: entry.fingerprint,
        sourceVersion: sourceChanged ? { increment: 1 } : undefined,
        systemSourceHash: entry.fingerprint,
        namespace: namespaceOf(entry.key),
        retiredAt: null,
      },
    });
    if (row.retiredAt) result.restored += 1;
    if (sourceChanged || row.retiredAt) result.updated += 1;
  }

  const bundled = new Set(entries.map((entry) => entry.key));
  for (const row of existing) {
    if (row.origin !== 'SYSTEM' || bundled.has(row.key) || row.retiredAt)
      continue;
    await tx.localizationKey.update({
      where: { id: row.id },
      data: { retiredAt: new Date() },
    });
    result.retired += 1;
  }

  const changed =
    result.created + result.updated + result.retired + result.restored > 0;
  if (changed) {
    await bumpCatalogVersion(tx);
    await audit.append(tx, {
      action: 'localization.keys_synced',
      actorType: 'SYSTEM',
      actorId: SYSTEM_SYNC_ACTOR_ID,
      targetType: 'LocalizationKey',
      targetId: 'system',
      metadata: { ...result },
    });
  }
  return result;
}
