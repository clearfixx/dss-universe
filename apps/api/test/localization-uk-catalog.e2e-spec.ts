/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/test/localization-uk-catalog.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Effective Ukrainian catalog contract (LOC-03 final acceptance): sourceUk is part of
 * the public uk catalog; an override is used only when fresh and valid; retired and
 * deleted keys are not returned; catalog version changes exactly when the effective
 * uk text changes.
 *
 * ⚠️ Important:
 * • Uses the real database (dss_loc_test) and the test-only admin boundary.
 * • Invalid or stale override rows that the write path would refuse are inserted
 *   directly to prove the read path ignores them.
 * • Cleanup removes only rows of this run's namespace.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  deleteCustomKeyLatest,
  saveTranslationLatest,
  updateCustomKeySourceLatest,
} from './support/localization-latest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';
import { LocalizationCatalogService } from '../src/modules/localization/infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../src/modules/localization/infrastructure/localization-registry.service';
import { ADMIN_SESSION_BOUNDARY } from '../src/modules/localization/domain/localization.rules';
import { AllowingTestAdminSession } from './support/allowing-admin-session';
import { createHash } from 'node:crypto';

const RUN = `ukcat${Date.now()}`;
const ACTOR = {
  id: 'loc-uk-catalog-actor',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
    'localization.history.read',
  ],
};
const sha = (text: string) =>
  createHash('sha256').update(text, 'utf8').digest('hex');

describe('Effective Ukrainian catalog (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let registry: LocalizationRegistryService;
  let catalog: LocalizationCatalogService;

  const ukMessages = async () => {
    const result = await catalog.publishedCatalog('uk');
    return new Map(result.messages.map((m) => [m.key, m.value]));
  };
  const version = async () => (await catalog.publishedCatalog('uk')).version;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_SESSION_BOUNDARY)
      .useClass(AllowingTestAdminSession)
      .compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    registry = app.get(LocalizationRegistryService);
    catalog = app.get(LocalizationCatalogService);
  });

  afterAll(async () => {
    if (!app) return;
    await prisma.localizationTranslation.deleteMany({
      where: { key: { namespace: RUN } },
    });
    await prisma.localizationKey.deleteMany({
      where: { namespace: RUN, origin: 'CUSTOM' },
    });
    // System keys cannot be deleted (database guard); retire them instead.
    await prisma.localizationKey.updateMany({
      where: { namespace: RUN, origin: 'SYSTEM' },
      data: { retiredAt: new Date() },
    });
    await prisma.auditRecord.deleteMany({ where: { actorId: ACTOR.id } });
    await app.close();
  });

  it('returns sourceUk when no override exists, with the exact response shape', async () => {
    const key = `${RUN}.plain`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Звичайний текст' });
    const result = await catalog.publishedCatalog('uk');
    expect(Object.keys(result).sort()).toEqual([
      'locale',
      'messages',
      'version',
    ]);
    expect(result.locale).toBe('uk');
    expect((await ukMessages()).get(key)).toBe('Звичайний текст');
  });

  it('uses a fresh valid override instead of sourceUk', async () => {
    const key = `${RUN}.override`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Джерело' });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'uk',
      value: 'Редакторський',
    });
    expect((await ukMessages()).get(key)).toBe('Редакторський');
  });

  it('falls back to sourceUk when the override is stale after a source change', async () => {
    const key = `${RUN}.stale`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Версія один' });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'uk',
      value: 'Редагування один',
    });
    await updateCustomKeySourceLatest(registry, prisma, ACTOR, {
      key,
      sourceUk: 'Версія два',
    });
    expect((await ukMessages()).get(key)).toBe('Версія два');
  });

  it('falls back to sourceUk when the stored override is invalid', async () => {
    const key = `${RUN}.invalid`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Надійне джерело' });
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    const uk = await prisma.localizationLanguage.findUniqueOrThrow({
      where: { normalizedCode: 'uk' },
    });
    // Bypasses the write path on purpose: a broken ICU value stored in the database.
    await prisma.localizationTranslation.create({
      data: {
        keyId: row.id,
        languageId: uk.id,
        value: 'Поганий {count',
        sourceHash: row.sourceHash,
        sourceVersion: row.sourceVersion,
      },
    });
    expect((await ukMessages()).get(key)).toBe('Надійне джерело');
  });

  it('keeps ICU plural, select and argument syntax of sourceUk unchanged', async () => {
    const key = `${RUN}.icu`;
    const source =
      'Новин: {count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}. {role, select, admin {Адмін} other {Користувач}} {name}';
    await registry.createCustomKey(ACTOR, { key, sourceUk: source });
    expect((await ukMessages()).get(key)).toBe(source);
  });

  it('does not return a retired SYSTEM key', async () => {
    const key = `${RUN}.retired`;
    await prisma.localizationKey.create({
      data: {
        key,
        namespace: RUN,
        origin: 'SYSTEM',
        sourceUk: 'Старий текст',
        sourceHash: sha('Старий текст'),
        sourceVersion: 1,
        systemSourceHash: sha('Старий текст'),
        retiredAt: new Date(),
      },
    });
    expect((await ukMessages()).has(key)).toBe(false);
  });

  it('does not return a deleted custom key', async () => {
    const key = `${RUN}.deleted`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Тимчасовий' });
    expect((await ukMessages()).has(key)).toBe(true);
    await deleteCustomKeyLatest(registry, prisma, ACTOR, key);
    expect((await ukMessages()).has(key)).toBe(false);
  });

  it('increments the catalog version when the effective uk text changes, and not on reads', async () => {
    const key = `${RUN}.version`;
    const v0 = await version();
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Один' });
    const v1 = await version();
    expect(v1).toBeGreaterThan(v0);
    expect(await version()).toBe(v1); // a read does not bump
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'uk',
      value: 'Редакція',
    });
    const v2 = await version();
    expect(v2).toBeGreaterThan(v1);
    await updateCustomKeySourceLatest(registry, prisma, ACTOR, {
      key,
      sourceUk: 'Два',
    });
    const v3 = await version();
    expect(v3).toBeGreaterThan(v2);
    await deleteCustomKeyLatest(registry, prisma, ACTOR, key);
    expect(await version()).toBeGreaterThan(v3);
  });

  it('does not create uk translation rows for custom keys', async () => {
    const key = `${RUN}.norow`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Без рядка' });
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    const count = await prisma.localizationTranslation.count({
      where: { keyId: row.id },
    });
    expect(count).toBe(0);
  });
});
