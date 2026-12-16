/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/localization-registry.service.ts
 *
 * 🎯 Purpose:
 * Administrative operations of the localization registry: languages, custom
 * keys, translations, translation history and the read-only deletion preview.
 *
 * ⚠️ Important:
 * • Every operation passes through AdminSessionBoundary first; denials are
 *   audited with result DENIED.
 * • Disabled languages accept and expose translations; only the public catalog
 *   filters them out.
 * • Language deletion is not exposed: a concurrent content write could race the
 *   dependency check (see LOCALIZATION_REGISTRY_API.md, blocker).
 * • Translation values go to the restricted history table, never to audit
 *   metadata.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { Permission } from '@api/core/authorization';
import {
  DEFAULT_LOCALE,
  isValidMessageKey,
  normalizeLocaleCode,
  validateSourceMessage,
  validateTranslation,
} from '@dss/localization';
import {
  ADMIN_SESSION_BOUNDARY,
  type AdminSessionBoundary,
  type LocalizationActor,
  LocalizationError,
  LANGUAGE_DELETION_BLOCKED_MESSAGE,
  NON_UK_ACTIVATION_BLOCKED_MESSAGE,
  UKRAINIAN_RENAME_BLOCKED_MESSAGE,
  findKeyPrefixCollision,
  isTranslationFresh,
  namespaceOf,
  sourceFingerprint,
  type ExpectedRevision,
} from '../domain/localization.rules';
import {
  assertRevision,
  keyGenerationConflict,
  revisionOf,
  sourceConflict,
  staleConflict,
  type RevisionState,
} from '../domain/localization-revision';

/** The locked key row as read by lockKeyShared. */
type KeyLockRow = {
  id: string;
  key: string;
  revision: number;
  sourceUk: string;
  sourceHash: string;
  sourceVersion: number;
  retiredAt: Date | null;
};
import { bumpCatalogVersion } from './catalog-version';
import { lockKeyRegistry } from './system-key-sync';

export type TranslationStatus = 'FRESH' | 'STALE' | 'MISSING';

/** Aggregate overview counts (LOC-04G G3). */
export type AdminOverviewView = {
  languageTotal: number;
  activeLanguageTotal: number;
  liveKeyTotal: number;
  retiredKeyTotal: number;
  systemKeyTotal: number;
  customKeyTotal: number;
};

export type KeyFilter = {
  includeRetired?: boolean;
  search?: string;
  namespace?: string;
  origin?: 'SYSTEM' | 'CUSTOM';
  locale?: string;
  status?: TranslationStatus;
  page?: number;
  pageSize?: number;
};

export type TranslationView = {
  /** Optimistic concurrency token: current row revision and immutable row id. */
  version: number;
  generationId: string;
  locale: string;
  value: string;
  status: TranslationStatus;
  invalid: boolean;
  sourceVersion: number;
  updatedAt: Date;
  updatedById: string | null;
};

export type KeyView = {
  version: number;
  generationId: string;
  id: string;
  key: string;
  namespace: string;
  origin: string;
  sourceUk: string;
  sourceVersion: number;
  context: string | null;
  retiredAt: Date | null;
  updatedAt: Date;
  translations: TranslationView[];
  selectedStatus: TranslationStatus | null;
};

export type DeletionPreview = {
  code: string;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
  translationCount: number;
  dependencies: Array<{
    category: 'NEWS' | 'RESEARCH' | 'USER_PREFERENCES';
    model: string;
    count: number;
  }>;
  canDelete: false;
  blockers: string[];
};

export type LanguageView = {
  id: string;
  version: number;
  generationId: string;
  code: string;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
  coverage: {
    totalKeys: number;
    fresh: number;
    stale: number;
    missing: number;
  };
  updatedAt: Date;
};

const MAX_PAGE_SIZE = 100;
const MAX_HISTORY = 200;

@Injectable()
export class LocalizationRegistryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
    @Inject(ADMIN_SESSION_BOUNDARY)
    private readonly boundary: AdminSessionBoundary,
  ) {}

  // ---- languages ----------------------------------------------------------

  async listLanguages(actor: LocalizationActor): Promise<LanguageView[]> {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'language_list',
    );
    const [languages, keyTotal, translations] = await Promise.all([
      this.prisma.localizationLanguage.findMany({
        orderBy: [{ isPrimary: 'desc' }, { code: 'asc' }],
      }),
      this.prisma.localizationKey.count({ where: { retiredAt: null } }),
      this.prisma.localizationTranslation.findMany({
        select: {
          languageId: true,
          sourceHash: true,
          sourceVersion: true,
          key: {
            select: { sourceHash: true, sourceVersion: true, retiredAt: true },
          },
        },
      }),
    ]);
    return languages.map((language) => {
      const rows = translations.filter(
        (row) => row.languageId === language.id && row.key.retiredAt === null,
      );
      const fresh = rows.filter((row) =>
        isTranslationFresh(row, row.key),
      ).length;
      return {
        id: language.id,
        version: language.revision,
        generationId: language.id,
        code: language.code,
        name: language.name,
        isActive: language.isActive,
        isPrimary: language.isPrimary,
        coverage: {
          totalKeys: keyTotal,
          fresh,
          stale: rows.length - fresh,
          missing: Math.max(0, keyTotal - rows.length),
        },
        updatedAt: language.updatedAt,
      };
    });
  }

  async createLanguage(
    actor: LocalizationActor,
    input: { code: string; name: string },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'language_create',
    );
    const code = this.canonicalCode(input.code);
    const name = this.validatedName(input.name);
    return this.write(async (tx) => {
      const created = await tx.localizationLanguage.create({
        data: {
          code,
          normalizedCode: code.toLowerCase(),
          name,
          isActive: false,
          isPrimary: false,
          createdById: actor.id,
          updatedById: actor.id,
        },
      });
      await this.record(
        tx,
        actor,
        'localization.language_created',
        'LocalizationLanguage',
        created.id,
        { code },
      );
      return created;
    });
  }

  async updateLanguageName(
    actor: LocalizationActor,
    code: string,
    name: string,
    expected: ExpectedRevision,
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'language_rename',
    );
    const validated = this.validatedName(name);
    return this.write(async (tx) => {
      const row = await this.languageOrThrow(tx, code);
      if (row.normalizedCode === DEFAULT_LOCALE)
        throw new LocalizationError(
          'CONFLICT',
          UKRAINIAN_RENAME_BLOCKED_MESSAGE,
        );
      assertRevision(revisionOf(row), expected);
      const won = await tx.localizationLanguage.updateMany({
        where: { id: row.id, revision: expected.version },
        data: {
          name: validated,
          updatedById: actor.id,
          revision: { increment: 1 },
        },
      });
      if (won.count !== 1)
        throw staleConflict(
          await tx.localizationLanguage.findUnique({
            where: { id: row.id },
            select: { id: true, revision: true },
          }),
          expected,
        );
      await bumpCatalogVersion(tx);
      await this.record(
        tx,
        actor,
        'localization.language_renamed',
        'LocalizationLanguage',
        row.id,
        { code: row.code },
      );
      return tx.localizationLanguage.findUniqueOrThrow({
        where: { id: row.id },
      });
    });
  }

  async setLanguageActive(
    actor: LocalizationActor,
    code: string,
    active: boolean,
    expected: ExpectedRevision,
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'language_activation',
    );
    const canonical = this.canonicalCode(code);
    if (active && canonical.toLowerCase() !== DEFAULT_LOCALE)
      throw new LocalizationError(
        'CONFLICT',
        NON_UK_ACTIVATION_BLOCKED_MESSAGE,
      );
    if (!active && canonical.toLowerCase() === DEFAULT_LOCALE)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Ukrainian is the primary language and cannot be deactivated.',
      );
    return this.write(async (tx) => {
      const row = await this.languageOrThrow(tx, canonical);
      assertRevision(revisionOf(row), expected);
      const won = await tx.localizationLanguage.updateMany({
        where: { id: row.id, revision: expected.version },
        data: {
          isActive: active,
          updatedById: actor.id,
          revision: { increment: 1 },
        },
      });
      if (won.count !== 1)
        throw staleConflict(
          await tx.localizationLanguage.findUnique({
            where: { id: row.id },
            select: { id: true, revision: true },
          }),
          expected,
        );
      await bumpCatalogVersion(tx);
      await this.record(
        tx,
        actor,
        active
          ? 'localization.language_activated'
          : 'localization.language_deactivated',
        'LocalizationLanguage',
        row.id,
        { code: row.code },
      );
      return tx.localizationLanguage.findUniqueOrThrow({
        where: { id: row.id },
      });
    });
  }

  /**
   * Read-only preview of what deleting a language would affect. The result is
   * always `canDelete: false` in this release; the blockers explain why.
   */
  async deletionPreview(
    actor: LocalizationActor,
    code: string,
  ): Promise<DeletionPreview> {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'language_deletion_preview',
    );
    const canonical = this.canonicalCode(code);
    const language = await this.languageOrThrow(this.prisma, canonical);
    const dependencies = await this.dependencyCounts(
      this.prisma,
      language.code,
    );
    const translationCount = await this.prisma.localizationTranslation.count({
      where: { languageId: language.id },
    });
    const blockers: string[] = [LANGUAGE_DELETION_BLOCKED_MESSAGE];
    if (language.isPrimary) blockers.push('Ukrainian cannot be deleted.');
    if (language.isActive)
      blockers.push('Deactivate the language before deleting it.');
    for (const dependency of dependencies)
      if (dependency.count > 0)
        blockers.push(
          `${dependency.count} record(s) reference this language in ${dependency.model}.`,
        );
    return {
      code: language.code,
      name: language.name,
      isActive: language.isActive,
      isPrimary: language.isPrimary,
      translationCount,
      dependencies,
      canDelete: false,
      blockers,
    };
  }

  // ---- keys ---------------------------------------------------------------

  /**
   * Read-only counts for the Localization Center overview (LOC-04G G3). Only
   * aggregate numbers leave the database; the registry is never loaded into
   * memory for statistics. Requires both languages and keys permissions.
   */
  async overview(actor: LocalizationActor): Promise<AdminOverviewView> {
    await this.authorize(
      actor,
      Permission.LocalizationLanguagesManage,
      'overview_read',
    );
    await this.authorize(
      actor,
      Permission.LocalizationKeysManage,
      'overview_read',
    );
    const [
      languageTotal,
      activeLanguageTotal,
      liveKeyTotal,
      retiredKeyTotal,
      systemKeyTotal,
      customKeyTotal,
    ] = await Promise.all([
      this.prisma.localizationLanguage.count(),
      this.prisma.localizationLanguage.count({ where: { isActive: true } }),
      this.prisma.localizationKey.count({ where: { retiredAt: null } }),
      this.prisma.localizationKey.count({
        where: { retiredAt: { not: null } },
      }),
      this.prisma.localizationKey.count({
        where: { retiredAt: null, origin: 'SYSTEM' },
      }),
      this.prisma.localizationKey.count({
        where: { retiredAt: null, origin: 'CUSTOM' },
      }),
    ]);
    return {
      languageTotal,
      activeLanguageTotal,
      liveKeyTotal,
      retiredKeyTotal,
      systemKeyTotal,
      customKeyTotal,
    };
  }

  async listKeys(actor: LocalizationActor, filter: KeyFilter) {
    await this.authorize(actor, Permission.LocalizationKeysManage, 'key_list');
    const pageSize = Math.min(
      Math.max(filter.pageSize ?? 50, 1),
      MAX_PAGE_SIZE,
    );
    const page = Math.max(filter.page ?? 1, 1);
    const locale = filter.locale ? this.canonicalCode(filter.locale) : null;
    const where: Prisma.LocalizationKeyWhereInput = {};
    if (!filter.includeRetired) where.retiredAt = null;
    if (filter.namespace) where.namespace = filter.namespace;
    if (filter.origin) where.origin = filter.origin;
    if (filter.search) {
      const term = filter.search.trim();
      where.OR = [
        { key: { contains: term, mode: 'insensitive' } },
        { sourceUk: { contains: term, mode: 'insensitive' } },
        {
          translations: {
            some: { value: { contains: term, mode: 'insensitive' } },
          },
        },
      ];
    }
    // Without a status filter, paging and counting run in the database: only the
    // requested page is read. A status filter depends on per-locale freshness, so
    // it is evaluated over the filtered set (residual, see LOC-04G notes).
    if (!filter.status) {
      const [total, rows] = await Promise.all([
        this.prisma.localizationKey.count({ where }),
        this.prisma.localizationKey.findMany({
          where,
          orderBy: { key: 'asc' },
          skip: (page - 1) * pageSize,
          take: pageSize,
          include: { translations: { include: { language: true } } },
        }),
      ]);
      return {
        items: rows.map((row) => this.keyView(row, locale)),
        total,
        page,
        pageSize,
      };
    }
    const rows = await this.prisma.localizationKey.findMany({
      where,
      orderBy: { key: 'asc' },
      include: { translations: { include: { language: true } } },
    });
    let views = rows.map((row) => this.keyView(row, locale));
    if (filter.status)
      views = views.filter((view) => view.selectedStatus === filter.status);
    const items = views.slice((page - 1) * pageSize, page * pageSize);
    return { items, total: views.length, page, pageSize };
  }

  async getKey(actor: LocalizationActor, key: string): Promise<KeyView> {
    await this.authorize(actor, Permission.LocalizationKeysManage, 'key_read');
    const row = await this.prisma.localizationKey.findUnique({
      where: { key },
      include: { translations: { include: { language: true } } },
    });
    if (!row) throw new LocalizationError('NOT_FOUND', 'Key not found.');
    return this.keyView(row, null);
  }

  async createCustomKey(
    actor: LocalizationActor,
    input: { key: string; sourceUk: string; context?: string | null },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationKeysManage,
      'key_create',
    );
    if (!isValidMessageKey(input.key))
      throw new LocalizationError('INVALID_INPUT', 'Invalid message key.');
    const source = this.validatedSource(input.sourceUk);
    const context = this.validatedContext(input.context);
    return this.write(async (tx) => {
      await lockKeyRegistry(tx);
      if (await tx.localizationKey.findUnique({ where: { key: input.key } }))
        throw new LocalizationError('CONFLICT', 'Key already exists.');
      // Retired keys count: their names stay reserved for restore.
      const names = (
        await tx.localizationKey.findMany({ select: { key: true } })
      ).map((row) => row.key);
      const collision = findKeyPrefixCollision(input.key, names);
      if (collision)
        throw new LocalizationError(
          'CONFLICT',
          `Key collides with existing key ${collision}.`,
        );
      const created = await tx.localizationKey.create({
        data: {
          key: input.key,
          namespace: namespaceOf(input.key),
          origin: 'CUSTOM',
          sourceUk: source,
          sourceHash: sourceFingerprint(source),
          sourceVersion: 1,
          context,
          systemSourceHash: null,
          createdById: actor.id,
          updatedById: actor.id,
        },
      });
      await bumpCatalogVersion(tx);
      await this.record(
        tx,
        actor,
        'localization.key_created',
        'LocalizationKey',
        created.id,
        { key: created.key },
      );
      return created;
    });
  }

  /**
   * Changes the Ukrainian source of a custom key. Translations made against the
   * previous source stop matching their fingerprint and leave the public catalog
   * until reviewed; they are not deleted.
   */
  async updateCustomKeySource(
    actor: LocalizationActor,
    input: { key: string; sourceUk: string; expected: ExpectedRevision },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationKeysManage,
      'key_source_change',
    );
    const source = this.validatedSource(input.sourceUk);
    return this.write(async (tx) => {
      const row = await this.keyRowOrDeleted(tx, input.key, input.expected);
      if (row.origin !== 'CUSTOM')
        throw new LocalizationError(
          'CONFLICT',
          'System keys are changed by synchronization, not by hand.',
        );
      assertRevision(revisionOf(row), input.expected);
      const fingerprint = sourceFingerprint(source);
      // A valid token with an unchanged source is a no-op: no revision, no version.
      if (fingerprint === row.sourceHash) return row;
      const won = await tx.localizationKey.updateMany({
        where: { id: row.id, revision: input.expected.version },
        data: {
          sourceUk: source,
          sourceHash: fingerprint,
          sourceVersion: { increment: 1 },
          updatedById: actor.id,
          revision: { increment: 1 },
        },
      });
      if (won.count !== 1)
        throw staleConflict(await this.keyState(tx, input.key), input.expected);
      const updated = await tx.localizationKey.findUniqueOrThrow({
        where: { id: row.id },
      });
      await bumpCatalogVersion(tx);
      await this.record(
        tx,
        actor,
        'localization.key_source_changed',
        'LocalizationKey',
        row.id,
        {
          key: row.key,
          sourceVersion: updated.sourceVersion,
        },
      );
      return updated;
    });
  }

  /** Context is descriptive metadata and is editable for every origin. */
  async updateKeyContext(
    actor: LocalizationActor,
    input: {
      key: string;
      context: string | null;
      expected: ExpectedRevision;
    },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationKeysManage,
      'key_context_change',
    );
    const context = this.validatedContext(input.context);
    return this.write(async (tx) => {
      const row = await this.keyRowOrDeleted(tx, input.key, input.expected);
      assertRevision(revisionOf(row), input.expected);
      const won = await tx.localizationKey.updateMany({
        where: { id: row.id, revision: input.expected.version },
        data: {
          context,
          updatedById: actor.id,
          revision: { increment: 1 },
        },
      });
      if (won.count !== 1)
        throw staleConflict(await this.keyState(tx, input.key), input.expected);
      await this.record(
        tx,
        actor,
        'localization.key_context_changed',
        'LocalizationKey',
        row.id,
        { key: row.key },
      );
      return tx.localizationKey.findUniqueOrThrow({ where: { id: row.id } });
    });
  }

  /**
   * Deletes a custom key with its translations. System keys are never deleted.
   * The key row is locked by the conditional SELECT ... FOR UPDATE. Translation
   * writers take the key FOR SHARE first (see saveTranslation), so none can
   * change or insert a translation between the history read and the cascade.
   */
  async deleteCustomKey(
    actor: LocalizationActor,
    input: { key: string; expected: ExpectedRevision },
  ): Promise<{ translationsRemoved: number }> {
    await this.authorize(
      actor,
      Permission.LocalizationKeysManage,
      'key_delete',
    );
    return this.write(async (tx) => {
      const row = await this.keyRowOrDeleted(tx, input.key, input.expected);
      if (row.origin !== 'CUSTOM')
        throw new LocalizationError(
          'CONFLICT',
          'System keys cannot be deleted; they are retired by synchronization.',
        );
      assertRevision(revisionOf(row), input.expected);
      const locked = await tx.$queryRaw<{ id: string }[]>`
        SELECT "id" FROM "localization_keys"
        WHERE "id" = ${row.id} AND "revision" = ${input.expected.version}
        FOR UPDATE`;
      if (locked.length !== 1)
        throw staleConflict(await this.keyState(tx, input.key), input.expected);
      const translations = await tx.localizationTranslation.findMany({
        where: { keyId: row.id },
        include: { language: true },
      });
      for (const translation of translations)
        await this.appendHistory(
          tx,
          actor,
          row.key,
          translation.language.code,
          'KEY_REMOVED',
          translation.value,
          null,
          translation.sourceVersion,
          null,
        );
      await tx.localizationKey.delete({ where: { id: row.id } });
      await bumpCatalogVersion(tx);
      await this.record(
        tx,
        actor,
        'localization.key_deleted',
        'LocalizationKey',
        row.id,
        {
          key: row.key,
          translationsRemoved: translations.length,
        },
      );
      return { translationsRemoved: translations.length };
    });
  }

  // ---- translations -------------------------------------------------------

  /**
   * Creates or updates one translation (LOC-04F). Lock order everywhere:
   * key row (shared), then translation row, then the catalog state. The
   * shared key lock makes deleteCustomKey (FOR UPDATE) and a concurrent
   * source change wait, so the checks below cannot go stale before the write.
   * `keyGenerationId` and `sourceVersion` are the editor's preconditions;
   * `expected` is required to change an existing translation. No silent upsert.
   * Checks run in this order: key exists, key generation, retirement, language,
   * source version, then the translation token.
   */
  async saveTranslation(
    actor: LocalizationActor,
    input: {
      key: string;
      locale: string;
      value: string;
      keyGenerationId: string;
      sourceVersion: number;
      expected: ExpectedRevision | null;
    },
  ): Promise<TranslationView> {
    await this.authorize(
      actor,
      Permission.LocalizationTranslationsManage,
      'translation_save',
    );
    const value = input.value.trim();
    if (value.length === 0)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Use removeTranslation to delete a translation.',
      );
    return this.write(async (tx) => {
      const key = await this.lockKeyShared(tx, input.key);
      if (!key) throw keyGenerationConflict(null, input.keyGenerationId);
      if (key.id !== input.keyGenerationId)
        throw keyGenerationConflict(key, input.keyGenerationId);
      if (key.retiredAt)
        throw new LocalizationError('CONFLICT', 'Key is retired.', {
          reason: 'KEY_RETIRED',
          expectedVersion: null,
          currentVersion: key.revision,
          currentGenerationId: key.id,
        });
      const language = await this.languageOrThrow(tx, input.locale);
      if (key.sourceVersion !== input.sourceVersion)
        throw sourceConflict(key, input.sourceVersion);
      const check = validateTranslation(key.sourceUk, value);
      if (!check.ok) throw new LocalizationError('INVALID_INPUT', check.reason);
      const existing = await tx.localizationTranslation.findUnique({
        where: { keyId_languageId: { keyId: key.id, languageId: language.id } },
      });
      if (!existing) {
        if (input.expected) throw staleConflict(null, input.expected);
        await tx.localizationTranslation.create({
          data: {
            keyId: key.id,
            languageId: language.id,
            value,
            sourceHash: key.sourceHash,
            sourceVersion: key.sourceVersion,
            updatedById: actor.id,
          },
        });
      } else {
        if (!input.expected) throw staleConflict(revisionOf(existing), null);
        assertRevision(revisionOf(existing), input.expected);
        const won = await tx.localizationTranslation.updateMany({
          where: { id: existing.id, revision: input.expected.version },
          data: {
            value,
            sourceHash: key.sourceHash,
            sourceVersion: key.sourceVersion,
            updatedById: actor.id,
            revision: { increment: 1 },
          },
        });
        if (won.count !== 1)
          throw staleConflict(
            await tx.localizationTranslation.findUnique({
              where: { id: existing.id },
              select: { id: true, revision: true },
            }),
            input.expected,
          );
      }
      const row = await tx.localizationTranslation.findUniqueOrThrow({
        where: { keyId_languageId: { keyId: key.id, languageId: language.id } },
      });
      await bumpCatalogVersion(tx);
      const auditId = await this.record(
        tx,
        actor,
        'localization.translation_saved',
        'LocalizationTranslation',
        row.id,
        {
          key: key.key,
          locale: language.code,
          sourceVersion: key.sourceVersion,
          created: existing === null,
        },
      );
      await this.appendHistory(
        tx,
        actor,
        key.key,
        language.code,
        existing ? 'UPDATED' : 'CREATED',
        existing?.value ?? null,
        value,
        key.sourceVersion,
        auditId,
      );
      return this.translationView(row, key, language.code);
    });
  }

  async removeTranslation(
    actor: LocalizationActor,
    input: { key: string; locale: string; expected: ExpectedRevision },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationTranslationsManage,
      'translation_remove',
    );
    return this.write(async (tx) => {
      const key = await this.lockKeyShared(tx, input.key);
      if (!key) throw staleConflict(null, input.expected);
      const language = await this.languageOrThrow(tx, input.locale);
      const existing = await tx.localizationTranslation.findUnique({
        where: { keyId_languageId: { keyId: key.id, languageId: language.id } },
      });
      if (!existing) throw staleConflict(null, input.expected);
      assertRevision(revisionOf(existing), input.expected);
      const won = await tx.localizationTranslation.deleteMany({
        where: { id: existing.id, revision: input.expected.version },
      });
      if (won.count !== 1)
        throw staleConflict(
          await tx.localizationTranslation.findUnique({
            where: { id: existing.id },
            select: { id: true, revision: true },
          }),
          input.expected,
        );
      await bumpCatalogVersion(tx);
      const auditId = await this.record(
        tx,
        actor,
        'localization.translation_removed',
        'LocalizationTranslation',
        existing.id,
        {
          key: key.key,
          locale: language.code,
        },
      );
      await this.appendHistory(
        tx,
        actor,
        key.key,
        language.code,
        'REMOVED',
        existing.value,
        null,
        existing.sourceVersion,
        auditId,
      );
      return true;
    });
  }

  /** Restricted: previous and new values of one translation, newest first. */
  /** Append-only history across keys, paged and filtered in the database (LOC-04G G5). */
  async historyPage(
    actor: LocalizationActor,
    filter: {
      keyCode?: string;
      languageCode?: string;
      action?: string;
      page?: number;
      pageSize?: number;
    },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationHistoryRead,
      'history_read',
    );
    const pageSize = Math.min(
      Math.max(filter.pageSize ?? 50, 1),
      MAX_PAGE_SIZE,
    );
    const page = Math.max(filter.page ?? 1, 1);
    const where: Prisma.LocalizationTranslationHistoryWhereInput = {};
    if (filter.keyCode) where.keyCode = filter.keyCode;
    if (filter.languageCode)
      where.languageCode = this.canonicalCode(filter.languageCode);
    if (filter.action) where.action = filter.action;
    const [total, items] = await Promise.all([
      this.prisma.localizationTranslationHistory.count({ where }),
      this.prisma.localizationTranslationHistory.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);
    return { items, total, page, pageSize };
  }

  async translationHistory(
    actor: LocalizationActor,
    input: { key: string; locale: string },
  ) {
    await this.authorize(
      actor,
      Permission.LocalizationHistoryRead,
      'history_read',
    );
    const locale = this.canonicalCode(input.locale);
    return this.prisma.localizationTranslationHistory.findMany({
      where: { keyCode: input.key, languageCode: locale },
      orderBy: { createdAt: 'desc' },
      take: MAX_HISTORY,
    });
  }

  // ---- helpers ------------------------------------------------------------

  /**
   * Boundary check with denial audit. A denied sensitive operation is recorded
   * with result DENIED in its own transaction, then the denial is re-thrown.
   */
  private async authorize(
    actor: LocalizationActor,
    permission: string,
    operation: string,
  ): Promise<void> {
    try {
      await this.boundary.require(actor, permission);
    } catch (error) {
      await this.prisma.$transaction((tx) =>
        this.audit.append(tx, {
          action: `localization.${operation}_denied`,
          actorType: 'USER',
          actorId: actor.id,
          targetType: 'LocalizationRegistry',
          targetId: 'registry',
          result: 'DENIED',
          metadata: { permission },
        }),
      );
      throw error;
    }
  }

  private async record(
    tx: TransactionClient,
    actor: LocalizationActor,
    action: string,
    targetType: string,
    targetId: string,
    metadata: Record<string, string | number | boolean>,
  ): Promise<string> {
    return this.audit.append(tx, {
      action,
      actorType: 'USER',
      actorId: actor.id,
      targetType,
      targetId,
      metadata,
    });
  }

  private async appendHistory(
    tx: TransactionClient,
    actor: LocalizationActor,
    keyCode: string,
    languageCode: string,
    action: 'CREATED' | 'UPDATED' | 'REMOVED' | 'KEY_REMOVED',
    previousValue: string | null,
    newValue: string | null,
    sourceVersion: number,
    auditRecordId: string | null,
  ): Promise<void> {
    await tx.localizationTranslationHistory.create({
      data: {
        keyCode,
        languageCode,
        action,
        previousValue,
        newValue,
        sourceVersion,
        actorId: actor.id,
        auditRecordId,
      },
    });
  }

  private async dependencyCounts(tx: TransactionClient, code: string) {
    const language = (column: string) => ({
      [column]: { equals: code, mode: 'insensitive' as const },
    });
    const [
      newsArticle,
      newsRevision,
      researchPage,
      researchManual,
      researchCollection,
      researchNavigationNode,
      researchSlugAlias,
      emailPreferences,
      emailDeliveries,
    ] = await Promise.all([
      tx.newsArticle.count({ where: language('language') }),
      tx.newsRevision.count({ where: language('language') }),
      tx.researchPage.count({ where: language('language') }),
      tx.researchManual.count({ where: language('language') }),
      tx.researchCollection.count({ where: language('language') }),
      tx.researchNavigationNode.count({ where: language('language') }),
      tx.researchSlugAlias.count({ where: language('language') }),
      tx.userNotificationPreferences.count({ where: language('emailLocale') }),
      tx.optionalEmailDelivery.count({ where: language('locale') }),
    ]);
    return [
      { category: 'NEWS' as const, model: 'NewsArticle', count: newsArticle },
      { category: 'NEWS' as const, model: 'NewsRevision', count: newsRevision },
      {
        category: 'RESEARCH' as const,
        model: 'ResearchPage',
        count: researchPage,
      },
      {
        category: 'RESEARCH' as const,
        model: 'ResearchManual',
        count: researchManual,
      },
      {
        category: 'RESEARCH' as const,
        model: 'ResearchCollection',
        count: researchCollection,
      },
      {
        category: 'RESEARCH' as const,
        model: 'ResearchNavigationNode',
        count: researchNavigationNode,
      },
      {
        category: 'RESEARCH' as const,
        model: 'ResearchSlugAlias',
        count: researchSlugAlias,
      },
      {
        category: 'USER_PREFERENCES' as const,
        model: 'UserNotificationPreferences',
        count: emailPreferences,
      },
      {
        category: 'USER_PREFERENCES' as const,
        model: 'OptionalEmailDelivery',
        count: emailDeliveries,
      },
    ];
  }

  private keyView(
    row: Prisma.LocalizationKeyGetPayload<{
      include: { translations: { include: { language: true } } };
    }>,
    locale: string | null,
  ): KeyView {
    const translations = row.translations
      .map(
        (translation): TranslationView =>
          this.translationView(translation, row, translation.language.code),
      )
      .sort((a, b) => a.locale.localeCompare(b.locale));
    const selected = locale
      ? (translations.find(
          (translation) =>
            translation.locale.toLowerCase() === locale.toLowerCase(),
        ) ?? null)
      : null;
    return {
      id: row.id,
      version: row.revision,
      generationId: row.id,
      key: row.key,
      namespace: row.namespace,
      origin: row.origin,
      sourceUk: row.sourceUk,
      sourceVersion: row.sourceVersion,
      context: row.context,
      retiredAt: row.retiredAt,
      updatedAt: row.updatedAt,
      translations,
      selectedStatus: locale ? (selected?.status ?? 'MISSING') : null,
    };
  }

  private canonicalCode(code: string): string {
    const canonical = normalizeLocaleCode(code);
    if (!canonical)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Unsupported language code.',
      );
    return canonical;
  }

  private validatedName(name: string): string {
    const trimmed = name.trim();
    if (trimmed.length < 1 || trimmed.length > 80)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Language name must be 1 to 80 characters.',
      );
    return trimmed;
  }

  private validatedSource(source: string): string {
    const text = source.trim();
    const check = validateSourceMessage(text);
    if (!check.ok) throw new LocalizationError('INVALID_INPUT', check.reason);
    return text;
  }

  private validatedContext(context: string | null | undefined): string | null {
    const trimmed = context?.trim() || null;
    if (trimmed && trimmed.length > 300)
      throw new LocalizationError('INVALID_INPUT', 'Context is too long.');
    return trimmed;
  }

  private async languageOrThrow(tx: TransactionClient, code: string) {
    const canonical = this.canonicalCode(code);
    const row = await tx.localizationLanguage.findUnique({
      where: { normalizedCode: canonical.toLowerCase() },
    });
    if (!row) throw new LocalizationError('NOT_FOUND', 'Language not found.');
    return row;
  }

  /** The key row, or a CONFLICT when the token was issued for a record that no longer exists. */
  private async keyRowOrDeleted(
    tx: TransactionClient,
    key: string,
    expected: ExpectedRevision,
  ) {
    const row = await tx.localizationKey.findUnique({ where: { key } });
    if (!row) throw staleConflict(null, expected);
    return row;
  }

  /** Current identity and revision of a key, for building a conflict. */
  private async keyState(
    tx: TransactionClient,
    key: string,
  ): Promise<RevisionState> {
    return tx.localizationKey.findUnique({
      where: { key },
      select: { id: true, revision: true },
    });
  }

  /**
   * The key row, shared-locked until the transaction ends. Translation writers
   * use it so they serialise with deleteCustomKey (FOR UPDATE) and with every
   * source, context or retirement change. Reads the latest committed values.
   */
  private async lockKeyShared(
    tx: TransactionClient,
    key: string,
  ): Promise<KeyLockRow | null> {
    const rows = await tx.$queryRaw<KeyLockRow[]>`
      SELECT "id", "key", "revision", "sourceUk", "sourceHash", "sourceVersion", "retiredAt"
      FROM "localization_keys"
      WHERE "key" = ${key}
      FOR SHARE`;
    return rows[0] ?? null;
  }

  private translationView(
    translation: {
      id: string;
      revision: number;
      value: string;
      sourceHash: string;
      sourceVersion: number;
      updatedAt: Date;
      updatedById: string | null;
    },
    key: { sourceUk: string; sourceHash: string; sourceVersion: number },
    locale: string,
  ): TranslationView {
    return {
      version: translation.revision,
      generationId: translation.id,
      locale,
      value: translation.value,
      status: isTranslationFresh(translation, key) ? 'FRESH' : 'STALE',
      invalid: !validateTranslation(key.sourceUk, translation.value).ok,
      sourceVersion: translation.sourceVersion,
      updatedAt: translation.updatedAt,
      updatedById: translation.updatedById,
    };
  }

  private async keyOrThrow(tx: TransactionClient, key: string) {
    const row = await tx.localizationKey.findUnique({ where: { key } });
    if (!row) throw new LocalizationError('NOT_FOUND', 'Key not found.');
    return row;
  }

  private async write<T>(
    work: (tx: TransactionClient) => Promise<T>,
  ): Promise<T> {
    try {
      return await this.prisma.$transaction(work);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      )
        throw new LocalizationError(
          'CONFLICT',
          'Conflicting localization data.',
          {
            reason: 'ALREADY_EXISTS',
            expectedVersion: null,
            currentVersion: null,
            currentGenerationId: null,
          },
        );
      // A foreign key vanished under the write: the parent record was deleted concurrently.
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2003'
      )
        throw new LocalizationError(
          'CONFLICT',
          'The record was deleted concurrently.',
          {
            reason: 'RECORD_DELETED',
            expectedVersion: null,
            currentVersion: null,
            currentGenerationId: null,
          },
        );
      throw error;
    }
  }
}
