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
 * • The Ukrainian catalog is the effective source text: every live SYSTEM and CUSTOM
 *   key is returned, with the published Ukrainian override when it is fresh and valid,
 *   otherwise with the registry source (sourceUk). The override stays a separate entity.
 * • Synchronization of system keys is not here; it runs from the seed only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { PrismaService, type TransactionClient } from '@api/core/database';
import {
  DEFAULT_LOCALE,
  validateSourceMessage,
  validateTranslation,
} from '@dss/localization';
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

type Tx = TransactionClient;

/**
 * Ukrainian (effective source text). Every live key is returned. The override is
 * used only when it is fresh and valid for the current sourceUk; otherwise the
 * registry source is returned. A source that is itself invalid is omitted.
 */
async function effectiveUkrainianMessages(
  tx: Tx,
  languageId: string,
): Promise<Array<{ key: string; value: string }>> {
  const keys = await tx.localizationKey.findMany({
    where: { retiredAt: null },
    select: {
      key: true,
      sourceUk: true,
      sourceHash: true,
      sourceVersion: true,
      translations: {
        where: { languageId },
        select: { value: true, sourceHash: true, sourceVersion: true },
      },
    },
    orderBy: { key: 'asc' },
  });
  const messages: Array<{ key: string; value: string }> = [];
  for (const key of keys) {
    const override = key.translations[0];
    const useOverride =
      override !== undefined &&
      isTranslationFresh(override, key) &&
      validateTranslation(key.sourceUk, override.value).ok;
    if (useOverride) {
      messages.push({ key: key.key, value: override.value });
    } else if (validateSourceMessage(key.sourceUk).ok) {
      messages.push({ key: key.key, value: key.sourceUk });
    }
  }
  return messages;
}

/** Other languages: published, fresh, valid translations only. */
async function publishedTranslations(
  tx: Tx,
  languageId: string,
): Promise<Array<{ key: string; value: string }>> {
  const rows = await tx.localizationTranslation.findMany({
    where: { languageId, key: { retiredAt: null } },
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
  return rows
    .filter((row) => isTranslationFresh(row, row.key))
    .filter((row) => validateTranslation(row.key.sourceUk, row.value).ok)
    .map((row) => ({ key: row.key.key, value: row.value }));
}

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
        const messages =
          language.normalizedCode === DEFAULT_LOCALE
            ? await effectiveUkrainianMessages(tx, language.id)
            : await publishedTranslations(tx, language.id);
        return { locale: language.code, version: state.version, messages };
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }
}
