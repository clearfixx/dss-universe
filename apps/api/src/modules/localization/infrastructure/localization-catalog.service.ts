/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/localization-catalog.service.ts
 *
 * 🎯 Purpose:
 * Public read side of the registry: active locales and the published catalog.
 *
 * ⚠️ Important:
 * • The catalog is read in one REPEATABLE READ transaction, so the version and
 *   the messages always describe the same snapshot.
 * • Disabled languages, stale translations and retired keys are never returned.
 * • Synchronization of system keys is not here; it runs from the seed only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import { validateTranslation } from '@dss/localization';
import {
  LocalizationError,
  isTranslationFresh,
} from '../domain/localization.rules';

export type PublishedCatalog = {
  locale: string;
  version: number;
  messages: Array<{ key: string; value: string }>;
};

export type ActiveLocale = { code: string; name: string; isPrimary: boolean };

@Injectable()
export class LocalizationCatalogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Public: active locales only, Ukrainian first. */
  async activeLocales(): Promise<ActiveLocale[]> {
    const rows = await this.prisma.localizationLanguage.findMany({
      where: { isActive: true },
      orderBy: [{ isPrimary: 'desc' }, { code: 'asc' }],
    });
    return rows.map((row) => ({
      code: row.code,
      name: row.name,
      isPrimary: row.isPrimary,
    }));
  }

  /** Public: published, fresh, valid translations of one active language. */
  async publishedCatalog(locale: string): Promise<PublishedCatalog> {
    return this.prisma.$transaction(
      async (tx) => {
        const language = await tx.localizationLanguage.findUnique({
          where: { normalizedCode: locale.toLowerCase() },
        });
        if (!language?.isActive)
          throw new LocalizationError(
            'NOT_FOUND',
            'Language is not available.',
          );
        const state = await tx.localizationCatalogState.findUniqueOrThrow({
          where: { id: 1 },
        });
        const rows = await tx.localizationTranslation.findMany({
          where: { languageId: language.id, key: { retiredAt: null } },
          select: {
            value: true,
            sourceHash: true,
            sourceVersion: true,
            key: {
              select: {
                key: true,
                sourceUk: true,
                sourceHash: true,
                sourceVersion: true,
              },
            },
          },
          orderBy: { key: { key: 'asc' } },
        });
        const messages = rows
          .filter((row) => isTranslationFresh(row, row.key))
          .filter((row) => validateTranslation(row.key.sourceUk, row.value).ok)
          .map((row) => ({ key: row.key.key, value: row.value }));
        return { locale: language.code, version: state.version, messages };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
