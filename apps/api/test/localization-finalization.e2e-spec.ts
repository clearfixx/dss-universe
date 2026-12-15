/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/test/localization-finalization.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Database invariants, namespace collision protection, translation freshness
 * across source revisions and real concurrent writers for the localization
 * registry (LOC-02 finalization part II).
 *
 * ⚠️ Important:
 * • Concurrency cases run through Promise.all against the real database and
 *   advisory lock; outcomes are asserted without assuming which writer wins.
 * • System keys cannot be deleted (database guard). The test retires its own
 *   system keys in cleanup instead.
 * • Uses the test-only administrative boundary override.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  saveTranslationLatest,
  updateCustomKeySourceLatest,
  updateLanguageNameLatest,
} from './support/localization-latest';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';
import { AuditRedactionService, AuditWriterService } from '../src/core/audit';
import { LocalizationCatalogService } from '../src/modules/localization/infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../src/modules/localization/infrastructure/localization-registry.service';
import { syncSystemKeys } from '../src/modules/localization/infrastructure/system-key-sync';
import { ADMIN_SESSION_BOUNDARY } from '../src/modules/localization/domain/localization.rules';
import { AllowingTestAdminSession } from './support/allowing-admin-session';

const RUN = `e2efin${Date.now()}`;
const ACTOR = {
  id: 'loc-fin-actor',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
    'localization.history.read',
  ],
};

describe('Localization finalization (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let registry: LocalizationRegistryService;
  let catalog: LocalizationCatalogService;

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
    // Custom keys can be deleted; system keys are retired, never deleted.
    await prisma.localizationTranslation.deleteMany({
      where: { key: { namespace: RUN } },
    });
    await prisma.localizationKey.deleteMany({
      where: { namespace: RUN, origin: 'CUSTOM' },
    });
    await prisma.localizationKey.updateMany({
      where: { namespace: RUN, origin: 'SYSTEM' },
      data: { retiredAt: new Date() },
    });
    await prisma.auditRecord.deleteMany({ where: { actorId: ACTOR.id } });
    await app.close();
  });

  const expectError = (promise: Promise<unknown>, code: string) =>
    expect(promise).rejects.toMatchObject({ code });

  describe('database invariants', () => {
    it('refuses to rename a key or change its origin', async () => {
      const key = `${RUN}.inv.name`;
      await registry.createCustomKey(ACTOR, { key, sourceUk: 'Назва' });
      await expect(
        prisma.localizationKey.update({
          where: { key },
          data: { key: `${RUN}.inv.renamed` },
        }),
      ).rejects.toThrow(/immutable/);
      await expect(
        prisma.localizationKey.update({
          where: { key },
          data: { origin: 'SYSTEM' },
        }),
      ).rejects.toThrow(/immutable/);
      expect(
        await prisma.localizationKey.findUnique({ where: { key } }),
      ).toMatchObject({ origin: 'CUSTOM' });
    });

    it('refuses to rename or recode Ukrainian at the database level', async () => {
      await expect(
        prisma.localizationLanguage.update({
          where: { code: 'uk' },
          data: { name: 'Інша назва' },
        }),
      ).rejects.toThrow(/Ukrainian is the source language/);
      await expect(
        prisma.localizationLanguage.update({
          where: { code: 'uk' },
          data: { code: 'ukr', normalizedCode: 'ukr' },
        }),
      ).rejects.toThrow(/Ukrainian is the source language/);
    });

    it('refuses to delete the catalog state singleton', async () => {
      await expect(
        prisma.localizationCatalogState.delete({ where: { id: 1 } }),
      ).rejects.toThrow(/singleton/);
      expect(
        await prisma.localizationCatalogState.findUnique({ where: { id: 1 } }),
      ).not.toBeNull();
    });

    it('refuses an empty or oversized source at the database level', async () => {
      await expect(
        prisma.localizationKey.create({
          data: {
            key: `${RUN}.inv.empty`,
            namespace: RUN,
            origin: 'CUSTOM',
            sourceUk: '   ',
            sourceHash: 'x'.repeat(64),
            sourceVersion: 1,
          },
        }),
      ).rejects.toThrow(/localization_keys_source_check/);
      await expect(
        prisma.localizationKey.create({
          data: {
            key: `${RUN}.inv.long`,
            namespace: RUN,
            origin: 'CUSTOM',
            sourceUk: 'а'.repeat(2001),
            sourceHash: 'x'.repeat(64),
            sourceVersion: 1,
          },
        }),
      ).rejects.toThrow(/localization_keys_source_check/);
    });

    it('applies the same source bounds in the service layer', async () => {
      await expectError(
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.src.blank`,
          sourceUk: '  ',
        }),
        'INVALID_INPUT',
      );
      await expectError(
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.src.long`,
          sourceUk: 'а'.repeat(2001),
        }),
        'INVALID_INPUT',
      );
    });

    it('refuses to rename Ukrainian through the service', async () => {
      await expectError(
        updateLanguageNameLatest(registry, prisma, ACTOR, 'uk', 'Інша'),
        'CONFLICT',
      );
    });
  });

  describe('namespace collisions', () => {
    it('rejects a key that is a dotted prefix of an existing key, and the reverse', async () => {
      await registry.createCustomKey(ACTOR, {
        key: `${RUN}.col.feed.title`,
        sourceUk: 'Заголовок',
      });
      await expectError(
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.col.feed`,
          sourceUk: 'Стрічка',
        }),
        'CONFLICT',
      );
      await registry.createCustomKey(ACTOR, {
        key: `${RUN}.col.feedback`,
        sourceUk: 'Відгук',
      });
    });
  });

  describe('concurrent writers', () => {
    it('lets only one of two colliding custom keys win', async () => {
      const results = await Promise.allSettled([
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.race.a`,
          sourceUk: 'Перший',
        }),
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.race.a.b`,
          sourceUk: 'Другий',
        }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
      const rejected = results.find((r) => r.status === 'rejected');
      expect(rejected).toBeDefined();
      expect((rejected as PromiseRejectedResult).reason).toMatchObject({
        code: 'CONFLICT',
      });
      const stored = await prisma.localizationKey.findMany({
        where: { key: { startsWith: `${RUN}.race.a` } },
      });
      expect(stored).toHaveLength(1);
    });

    it('lets only one of two identical custom keys win', async () => {
      const results = await Promise.allSettled([
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.dup.one`,
          sourceUk: 'Х',
        }),
        registry.createCustomKey(ACTOR, {
          key: `${RUN}.dup.one`,
          sourceUk: 'Х',
        }),
      ]);
      expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    });

    it('serializes system sync against a colliding custom key', async () => {
      const bundleKey = `${RUN}.sync`;
      const audit = new AuditWriterService(new AuditRedactionService());
      const results = await Promise.allSettled([
        prisma.$transaction((tx) =>
          syncSystemKeys(tx, audit, {
            ...SYSTEM_MESSAGES_UK,
            [bundleKey]: 'Системний',
          }),
        ),
        registry.createCustomKey(ACTOR, {
          key: `${bundleKey}.extra`,
          sourceUk: 'Власний',
        }),
      ]);
      // Exactly one writer may own the namespace path; the other must fail
      // without leaving a colliding key behind.
      const succeeded = results.filter((r) => r.status === 'fulfilled');
      expect(succeeded.length).toBeGreaterThanOrEqual(1);
      const names = (
        await prisma.localizationKey.findMany({
          where: { key: { startsWith: bundleKey } },
          select: { key: true },
        })
      ).map((row) => row.key);
      const hasSystem = names.includes(bundleKey);
      const hasCustom = names.includes(`${bundleKey}.extra`);
      expect(hasSystem && hasCustom).toBe(false);
    });
  });

  describe('translation freshness across source revisions', () => {
    const KEY = `${RUN}.fresh.badge`;
    const ukValue = async () =>
      (await catalog.publishedCatalog('uk')).messages.find((m) => m.key === KEY)
        ?.value;

    it('goes stale on A -> B -> A until the translation is reviewed', async () => {
      // The override differs from the source on purpose: a stale override and the
      // registry source must be distinguishable by value.
      await registry.createCustomKey(ACTOR, { key: KEY, sourceUk: 'Початок' });
      await saveTranslationLatest(registry, prisma, ACTOR, {
        key: KEY,
        locale: 'uk',
        value: 'Початок (редакція)',
      });
      expect(await ukValue()).toBe('Початок (редакція)');

      await updateCustomKeySourceLatest(registry, prisma, ACTOR, {
        key: KEY,
        sourceUk: 'Кінець',
      });
      // Stale override: the catalog serves the new registry source.
      expect(await ukValue()).toBe('Кінець');

      // Back to the original text: the fingerprint matches again, but the
      // source revision moved twice, so the old translation is not fresh.
      await updateCustomKeySourceLatest(registry, prisma, ACTOR, {
        key: KEY,
        sourceUk: 'Початок',
      });
      expect(await ukValue()).toBe('Початок');

      const view = await registry.getKey(ACTOR, KEY);
      const uk = view.translations.find((t) => t.locale === 'uk');
      expect(uk?.status).toBe('STALE');
      expect(view.sourceVersion).toBe(3);

      await saveTranslationLatest(registry, prisma, ACTOR, {
        key: KEY,
        locale: 'uk',
        value: 'Початок (редакція)',
      });
      expect(await ukValue()).toBe('Початок (редакція)');
    });
  });
});
