/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/localization-registry.service.ts
 *
 * 🎯 Purpose:
 * Administrative writes of the localization registry: languages, custom keys
 * and translations. Every write is audited and bumps the catalog version in
 * the same transaction.
 *
 * ⚠️ Important:
 * System keys are owned by synchronization and are read-only here.
 * Non-Ukrainian languages cannot be activated in this release.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuditWriterService } from '@api/core/audit';
import { PrismaService, type TransactionClient } from '@api/core/database';
import { Permission } from '@api/core/authorization';
import {
  isValidMessageKey,
  normalizeLocaleCode,
  validateSourceMessage,
  validateTranslation,
} from '@dss/localization';
import {
  assertAdministrationAllowed,
  isPrimaryLanguage,
  LocalizationError,
  type LocalizationActor,
  namespaceOf,
  NON_UK_ACTIVATION_BLOCKED_MESSAGE,
  sourceFingerprint,
} from '../domain/localization.rules';
import { bumpCatalogVersion } from './catalog-version';

export type LocalizationLanguageRecord = {
  code: string;
  name: string;
  isActive: boolean;
  isPrimary: boolean;
};

@Injectable()
export class LocalizationRegistryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditWriterService,
  ) {}

  // ---- languages ----------------------------------------------------------

  async listLanguages(actor: LocalizationActor) {
    assertAdministrationAllowed(actor, Permission.LocalizationLanguagesManage);
    return this.prisma.localizationLanguage.findMany({
      orderBy: [{ isPrimary: 'desc' }, { code: 'asc' }],
    });
  }

  async createLanguage(
    actor: LocalizationActor,
    input: { code: string; name: string },
  ) {
    assertAdministrationAllowed(actor, Permission.LocalizationLanguagesManage);
    const code = normalizeLocaleCode(input.code);
    if (!code)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Unsupported language code.',
      );
    const name = input.name.trim();
    if (name.length < 1 || name.length > 80)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Language name must be 1 to 80 characters.',
      );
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
      await this.audit.append(tx, {
        action: 'localization.language_created',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationLanguage',
        targetId: created.id,
        metadata: { code },
      });
      return created;
    });
  }

  async setLanguageActive(
    actor: LocalizationActor,
    code: string,
    active: boolean,
  ) {
    assertAdministrationAllowed(actor, Permission.LocalizationLanguagesManage);
    if (active && !isPrimaryLanguage(code))
      throw new LocalizationError(
        'CONFLICT',
        NON_UK_ACTIVATION_BLOCKED_MESSAGE,
      );
    if (!active && isPrimaryLanguage(code))
      throw new LocalizationError(
        'INVALID_INPUT',
        'Ukrainian is the primary language and cannot be deactivated.',
      );
    return this.write(async (tx) => {
      const row = await this.languageOrThrow(tx, code);
      const updated = await tx.localizationLanguage.update({
        where: { id: row.id },
        data: { isActive: active, updatedById: actor.id },
      });
      await bumpCatalogVersion(tx);
      await this.audit.append(tx, {
        action: active
          ? 'localization.language_activated'
          : 'localization.language_deactivated',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationLanguage',
        targetId: row.id,
        metadata: { code },
      });
      return updated;
    });
  }

  async deleteLanguage(actor: LocalizationActor, code: string) {
    assertAdministrationAllowed(actor, Permission.LocalizationLanguagesManage);
    if (isPrimaryLanguage(code))
      throw new LocalizationError(
        'INVALID_INPUT',
        'Ukrainian cannot be deleted.',
      );
    return this.write(async (tx) => {
      const row = await this.languageOrThrow(tx, code);
      if (row.isActive)
        throw new LocalizationError(
          'CONFLICT',
          'Deactivate the language before deleting it.',
        );
      const usage = await Promise.all([
        tx.newsArticle.count({ where: { language: code } }),
        tx.newsRevision.count({ where: { language: code } }),
        tx.researchPage.count({ where: { language: code } }),
        tx.researchManual.count({ where: { language: code } }),
        tx.researchCollection.count({ where: { language: code } }),
        tx.researchNavigationNode.count({ where: { language: code } }),
        tx.researchSlugAlias.count({ where: { language: code } }),
      ]);
      if (usage.some((count) => count > 0))
        throw new LocalizationError(
          'CONFLICT',
          'Language is in use by existing news or research content.',
        );
      await tx.localizationTranslation.deleteMany({
        where: { languageId: row.id },
      });
      await tx.localizationLanguage.delete({ where: { id: row.id } });
      await bumpCatalogVersion(tx);
      await this.audit.append(tx, {
        action: 'localization.language_deleted',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationLanguage',
        targetId: row.id,
        metadata: { code },
      });
      return true;
    });
  }

  // ---- keys ---------------------------------------------------------------

  async listKeys(actor: LocalizationActor, namespace?: string) {
    assertAdministrationAllowed(actor, Permission.LocalizationKeysManage);
    return this.prisma.localizationKey.findMany({
      where: namespace ? { namespace } : undefined,
      orderBy: { key: 'asc' },
    });
  }

  async createCustomKey(
    actor: LocalizationActor,
    input: { key: string; sourceUk: string; context?: string | null },
  ) {
    assertAdministrationAllowed(actor, Permission.LocalizationKeysManage);
    if (!isValidMessageKey(input.key))
      throw new LocalizationError('INVALID_INPUT', 'Invalid message key.');
    const source = this.validatedSource(input.sourceUk);
    const context = input.context?.trim() || null;
    if (context && context.length > 300)
      throw new LocalizationError('INVALID_INPUT', 'Context is too long.');
    return this.write(async (tx) => {
      const exists = await tx.localizationKey.findUnique({
        where: { key: input.key },
      });
      if (exists)
        throw new LocalizationError('CONFLICT', 'Key already exists.');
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
      await this.audit.append(tx, {
        action: 'localization.key_created',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationKey',
        targetId: created.id,
        metadata: { key: created.key },
      });
      return created;
    });
  }

  /**
   * Changes the Ukrainian source of a custom key. Translations made against the
   * previous source stop matching their fingerprint and leave the catalog until
   * they are reviewed; they are not deleted.
   */
  async updateCustomKeySource(
    actor: LocalizationActor,
    input: { key: string; sourceUk: string },
  ) {
    assertAdministrationAllowed(actor, Permission.LocalizationKeysManage);
    const source = this.validatedSource(input.sourceUk);
    return this.write(async (tx) => {
      const row = await this.keyOrThrow(tx, input.key);
      if (row.origin !== 'CUSTOM')
        throw new LocalizationError(
          'CONFLICT',
          'System keys are changed by synchronization, not by hand.',
        );
      const fingerprint = sourceFingerprint(source);
      if (fingerprint === row.sourceHash) return row;
      const updated = await tx.localizationKey.update({
        where: { id: row.id },
        data: {
          sourceUk: source,
          sourceHash: fingerprint,
          sourceVersion: { increment: 1 },
          updatedById: actor.id,
        },
      });
      await bumpCatalogVersion(tx);
      await this.audit.append(tx, {
        action: 'localization.key_source_changed',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationKey',
        targetId: row.id,
        metadata: { key: row.key, sourceVersion: updated.sourceVersion },
      });
      return updated;
    });
  }

  // ---- translations -------------------------------------------------------

  async saveTranslation(
    actor: LocalizationActor,
    input: { key: string; locale: string; value: string },
  ) {
    assertAdministrationAllowed(
      actor,
      Permission.LocalizationTranslationsManage,
    );
    const value = input.value.trim();
    if (value.length === 0)
      throw new LocalizationError(
        'INVALID_INPUT',
        'Use removeTranslation to delete a translation.',
      );
    return this.write(async (tx) => {
      const key = await this.keyOrThrow(tx, input.key);
      if (key.retiredAt)
        throw new LocalizationError('CONFLICT', 'Key is retired.');
      const language = await this.languageOrThrow(tx, input.locale);
      if (!language.isActive)
        throw new LocalizationError(
          'CONFLICT',
          'Language must be active before it can be translated.',
        );
      const check = validateTranslation(key.sourceUk, value);
      if (!check.ok) throw new LocalizationError('INVALID_INPUT', check.reason);
      const row = await tx.localizationTranslation.upsert({
        where: {
          keyId_languageId: { keyId: key.id, languageId: language.id },
        },
        create: {
          keyId: key.id,
          languageId: language.id,
          value,
          sourceHash: key.sourceHash,
          sourceVersion: key.sourceVersion,
          updatedById: actor.id,
        },
        update: {
          value,
          sourceHash: key.sourceHash,
          sourceVersion: key.sourceVersion,
          updatedById: actor.id,
        },
      });
      await bumpCatalogVersion(tx);
      await this.audit.append(tx, {
        action: 'localization.translation_saved',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationTranslation',
        targetId: row.id,
        metadata: {
          key: key.key,
          locale: language.code,
          sourceVersion: key.sourceVersion,
        },
      });
      return row;
    });
  }

  async removeTranslation(
    actor: LocalizationActor,
    input: { key: string; locale: string },
  ) {
    assertAdministrationAllowed(
      actor,
      Permission.LocalizationTranslationsManage,
    );
    return this.write(async (tx) => {
      const key = await this.keyOrThrow(tx, input.key);
      const language = await this.languageOrThrow(tx, input.locale);
      const existing = await tx.localizationTranslation.findUnique({
        where: {
          keyId_languageId: { keyId: key.id, languageId: language.id },
        },
      });
      if (!existing) return false;
      await tx.localizationTranslation.delete({ where: { id: existing.id } });
      await bumpCatalogVersion(tx);
      await this.audit.append(tx, {
        action: 'localization.translation_removed',
        actorType: 'USER',
        actorId: actor.id,
        targetType: 'LocalizationTranslation',
        targetId: existing.id,
        metadata: { key: key.key, locale: language.code },
      });
      return true;
    });
  }

  // ---- helpers ------------------------------------------------------------

  private validatedSource(source: string): string {
    const text = source.trim();
    const check = validateSourceMessage(text);
    if (!check.ok) throw new LocalizationError('INVALID_INPUT', check.reason);
    return text;
  }

  private async languageOrThrow(tx: TransactionClient, code: string) {
    const row = await tx.localizationLanguage.findUnique({
      where: { normalizedCode: code.toLowerCase() },
    });
    if (!row) throw new LocalizationError('NOT_FOUND', 'Language not found.');
    return row;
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
        );
      throw error;
    }
  }
}
