/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/localization-catalog.service.ts
 *
 * 🎯 Purpose:
 * Public read of the published catalog and the idempotent synchronization of
 * bundled system keys.
 *
 * ⚠️ Important:
 * The public catalog returns only translations whose fingerprint still matches
 * the key source. Stale translations are excluded, never served.
 * Synchronization never deletes keys; removed system keys are retired.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService } from '@api/core/database';
import { Permission } from '@api/core/authorization';
import { validateSourceMessage, isValidMessageKey } from '@dss/localization';
import {
  assertAdministrationAllowed,
  type LocalizationActor,
  LocalizationError,
  namespaceOf,
  sourceFingerprint,
} from '../domain/localization.rules';
import { bumpCatalogVersion } from './catalog-version';

export type PublishedCatalog = {
  locale: string;
  version: number;
  messages: Array<{ key: string; value: string }>;
};

export type SyncResult = {
  created: number;
  updated: number;
  retired: number;
  restored: number;
};

@Injectable()
export class LocalizationCatalogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
  ) {}

  /** Public: published, fresh translations of one active language. */
  async publishedCatalog(locale: string): Promise<PublishedCatalog> {
    const language = await this.prisma.localizationLanguage.findUnique({
      where: { normalizedCode: locale.toLowerCase() },
    });
    if (!language?.isActive)
      throw new LocalizationError('NOT_FOUND', 'Language is not available.');
    const [state, rows] = await Promise.all([
      this.prisma.localizationCatalogState.findUniqueOrThrow({
        where: { id: 1 },
      }),
      this.prisma.localizationTranslation.findMany({
        where: {
          languageId: language.id,
          key: { retiredAt: null },
        },
        select: {
          value: true,
          sourceHash: true,
          key: { select: { key: true, sourceHash: true } },
        },
        orderBy: { key: { key: 'asc' } },
      }),
    ]);
    const messages = rows
      .filter((row) => row.sourceHash === row.key.sourceHash)
      .map((row) => ({ key: row.key.key, value: row.value }));
    return { locale: language.code, version: state.version, messages };
  }

  /**
   * Makes system keys match the bundled catalog. Idempotent: running it again
   * on the same bundle changes nothing and does not bump the catalog version.
   * The whole run is one transaction; any invalid bundled entry aborts it.
   */
  async syncSystemKeys(
    actor: LocalizationActor,
    bundle: Readonly<Record<string, string>>,
  ): Promise<SyncResult> {
    assertAdministrationAllowed(actor, Permission.LocalizationKeysManage);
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

    return this.prisma.$transaction(async (tx) => {
      const existing = await tx.localizationKey.findMany();
      const byKey = new Map(existing.map((row) => [row.key, row]));
      const result: SyncResult = {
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
        const unchanged =
          row.systemSourceHash === entry.fingerprint && row.retiredAt === null;
        if (unchanged) continue;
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
        await this.audit.append(tx, {
          action: 'localization.keys_synced',
          actorType: 'USER',
          actorId: actor.id,
          targetType: 'LocalizationKey',
          targetId: 'system',
          metadata: { ...result },
        });
      }
      return result;
    });
  }
}
