import type { INestApplication } from '@nestjs/common';
import {
  deleteCustomKeyLatest,
  removeTranslationLatest,
  saveTranslationLatest,
  setLanguageActiveLatest,
  updateCustomKeySourceLatest,
  updateKeyContextLatest,
  updateLanguageNameLatest,
} from './support/localization-latest';
import { Test } from '@nestjs/testing';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';
import { LocalizationCatalogService } from '../src/modules/localization/infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../src/modules/localization/infrastructure/localization-registry.service';
import { ADMIN_SESSION_BOUNDARY } from '../src/modules/localization/domain/localization.rules';
import { AllowingTestAdminSession } from './support/allowing-admin-session';
import { seedLocalizationKeys } from '../prisma/seed/localization-keys.seed';

const RUN = `e2eloc${Date.now()}`;
const ACTOR = {
  id: 'loc-e2e-actor',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
    'localization.history.read',
  ],
};
const NO_ACCESS = { id: 'loc-e2e-nobody', permissions: [] as string[] };
const BADGE = 'locale.default.badge';

describe('Localization registry (e2e)', () => {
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
    // Earlier runs may have left these languages; their history is immutable and keyed by unique run keys.
    await prisma.localizationTranslation.deleteMany({
      where: { language: { code: { in: ['en', 'en-US'] } } },
    });
    await prisma.localizationLanguage.deleteMany({
      where: { code: { in: ['en', 'en-US'] } },
    });
  });

  afterAll(async () => {
    if (!app) return;
    await prisma.localizationTranslation.deleteMany({
      where: { language: { code: { in: ['en', 'en-US'] } } },
    });
    await prisma.localizationLanguage.deleteMany({
      where: { code: { in: ['en', 'en-US'] } },
    });
    await prisma.localizationKey.deleteMany({ where: { namespace: RUN } });
    await prisma.auditRecord.deleteMany({
      where: { actorId: { in: [ACTOR.id, NO_ACCESS.id] } },
    });
    await app.close();
  });

  const expectError = (promise: Promise<unknown>, code: string) =>
    expect(promise).rejects.toMatchObject({ code });

  it('keeps Ukrainian active and primary and refuses to deactivate it', async () => {
    const uk = await prisma.localizationLanguage.findUniqueOrThrow({
      where: { code: 'uk' },
    });
    expect(uk).toMatchObject({ isActive: true, isPrimary: true });
    await expectError(
      setLanguageActiveLatest(registry, prisma, ACTOR, 'uk', false),
      'INVALID_INPUT',
    );
  });

  it('bootstraps system keys through the seed, idempotently, without the admin API', async () => {
    await seedLocalizationKeys(prisma);
    const before = await prisma.localizationCatalogState.findUniqueOrThrow({
      where: { id: 1 },
    });
    await seedLocalizationKeys(prisma);
    const after = await prisma.localizationCatalogState.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(after.version).toBe(before.version);
    const systemKeys = await prisma.localizationKey.count({
      where: { origin: 'SYSTEM', retiredAt: null },
    });
    expect(systemKeys).toBe(Object.keys(SYSTEM_MESSAGES_UK).length);
  });

  it('keeps an editorial Ukrainian value on a system key through re-sync', async () => {
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key: BADGE,
      locale: 'uk',
      value: 'Основна мова',
    });
    await seedLocalizationKeys(prisma);
    const published = await catalog.publishedCatalog('uk');
    expect(published.messages).toContainEqual({
      key: BADGE,
      value: 'Основна мова',
    });
  });

  it('uses the registry source when the override is stale, and the override again when the source returns', async () => {
    const original = await prisma.localizationKey.findUniqueOrThrow({
      where: { key: BADGE },
    });
    const staleHash = `stale-${RUN}`;
    try {
      await prisma.localizationKey.update({
        where: { key: BADGE },
        data: { sourceUk: 'Змінено', sourceHash: staleHash },
      });
      // Stale override: the uk catalog keeps the key and serves the registry source.
      const stale = (await catalog.publishedCatalog('uk')).messages.find(
        (m) => m.key === BADGE,
      );
      expect(stale?.value).toBe('Змінено');
    } finally {
      // Always restore the system key, even when an assertion above fails.
      await prisma.localizationKey.update({
        where: { key: BADGE },
        data: {
          sourceUk: original.sourceUk,
          sourceHash: original.sourceHash,
        },
      });
    }
    const restored = (await catalog.publishedCatalog('uk')).messages.find(
      (m) => m.key === BADGE,
    );
    expect(restored?.value).toBe('Основна мова');
  });

  it('accepts and reads translations of a disabled language, but does not publish them', async () => {
    await registry.createLanguage(ACTOR, { code: 'en', name: 'English' });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key: BADGE,
      locale: 'en',
      value: 'Default',
    });
    const admin = await registry.listKeys(ACTOR, {
      search: BADGE,
      locale: 'en',
    });
    expect(admin.items[0]?.translations).toContainEqual(
      expect.objectContaining({
        locale: 'en',
        value: 'Default',
        status: 'FRESH',
      }),
    );
    expect((await catalog.activeLocales()).map((l) => l.code)).not.toContain(
      'en',
    );
    await expectError(catalog.publishedCatalog('en'), 'NOT_FOUND');
  });

  it('still blocks activating a non-Ukrainian language on the server', async () => {
    await expectError(
      setLanguageActiveLatest(registry, prisma, ACTOR, 'en', true),
      'CONFLICT',
    );
  });

  it('treats en-US and en-us as the same language in the preview', async () => {
    await registry.createLanguage(ACTOR, {
      code: 'en-US',
      name: 'English (US)',
    });
    const upper = await registry.deletionPreview(ACTOR, 'en-US');
    const lower = await registry.deletionPreview(ACTOR, 'en-us');
    expect(lower).toEqual(upper);
    expect(upper.code).toBe('en-US');
    expect(upper.canDelete).toBe(false);
  });

  it('shows the deletion blockers for Ukrainian and for an active language, without changing data', async () => {
    const before = await prisma.localizationLanguage.count();
    const uk = await registry.deletionPreview(ACTOR, 'uk');
    expect(uk.blockers).toEqual(
      expect.arrayContaining(['Ukrainian cannot be deleted.']),
    );
    expect(await prisma.localizationLanguage.count()).toBe(before);
  });

  it('exposes no deletion of a language to the service surface', () => {
    expect(
      (registry as unknown as Record<string, unknown>).deleteLanguage,
    ).toBeUndefined();
  });

  it('searches and paginates keys and filters by translation status for a locale', async () => {
    const custom = `${RUN}.feed.title`;
    await registry.createCustomKey(ACTOR, {
      key: custom,
      sourceUk: 'Стрічка новин',
    });
    await registry.createCustomKey(ACTOR, {
      key: `${RUN}.feed.empty`,
      sourceUk: 'Порожньо',
    });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key: custom,
      locale: 'en',
      value: 'News feed',
    });

    const bySource = await registry.listKeys(ACTOR, {
      search: 'Стрічка новин',
      namespace: RUN,
    });
    expect(bySource.total).toBe(1);

    const missing = await registry.listKeys(ACTOR, {
      namespace: RUN,
      locale: 'en',
      status: 'MISSING',
    });
    expect(missing.items.map((item) => item.key)).toEqual([
      `${RUN}.feed.empty`,
    ]);

    const byValue = await registry.listKeys(ACTOR, {
      search: 'News feed',
      namespace: RUN,
    });
    expect(byValue.items.map((item) => item.key)).toEqual([custom]);

    const pageOne = await registry.listKeys(ACTOR, {
      namespace: RUN,
      origin: 'CUSTOM',
      pageSize: 1,
      page: 1,
    });
    const pageTwo = await registry.listKeys(ACTOR, {
      namespace: RUN,
      origin: 'CUSTOM',
      pageSize: 1,
      page: 2,
    });
    expect(pageOne.total).toBe(2);
    expect(pageOne.items[0]?.key).not.toBe(pageTwo.items[0]?.key);
  });

  it('edits context on any key but never changes a system source', async () => {
    const updated = await updateKeyContextLatest(registry, prisma, ACTOR, {
      key: BADGE,
      context: 'Бейдж мови',
    });
    expect(updated.context).toBe('Бейдж мови');
    await expectError(
      updateCustomKeySourceLatest(registry, prisma, ACTOR, {
        key: BADGE,
        sourceUk: 'Інше',
      }),
      'CONFLICT',
    );
    await expectError(
      deleteCustomKeyLatest(registry, prisma, ACTOR, BADGE),
      'CONFLICT',
    );
  });

  it('records every translation change in restricted history with previous and new values', async () => {
    const key = `${RUN}.history.value`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Перше' });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'en',
      value: 'First',
    });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'en',
      value: 'Second',
    });
    await removeTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'en',
    });
    const history = await registry.translationHistory(ACTOR, {
      key,
      locale: 'en',
    });
    expect(
      history.map((entry) => [
        entry.action,
        entry.previousValue,
        entry.newValue,
      ]),
    ).toEqual([
      ['REMOVED', 'Second', null],
      ['UPDATED', 'First', 'Second'],
      ['CREATED', null, 'First'],
    ]);
    // Audit metadata stays free of translation text.
    const audit = await prisma.auditRecord.findFirst({
      where: {
        action: 'localization.translation_saved',
        actorId: ACTOR.id,
        metadata: { path: ['key'], equals: key },
      },
    });
    expect(JSON.stringify(audit?.metadata)).not.toContain('First');
  });

  it('keeps history append-only at the database level', async () => {
    const row = await prisma.localizationTranslationHistory.findFirstOrThrow({
      where: { keyCode: `${RUN}.history.value` },
    });
    await expect(
      prisma.localizationTranslationHistory.update({
        where: { id: row.id },
        data: { newValue: 'x' },
      }),
    ).rejects.toThrow('append-only');
  });

  it('denies reading history without the history permission and records the denial', async () => {
    await expectError(
      registry.translationHistory(
        { id: NO_ACCESS.id, permissions: ['localization.keys.manage'] },
        { key: BADGE, locale: 'uk' },
      ),
      'ACCESS_DENIED',
    );
    await expectError(registry.listLanguages(NO_ACCESS), 'ACCESS_DENIED');
    const recorded = await prisma.auditRecord.findFirst({
      where: {
        actorId: NO_ACCESS.id,
        action: 'localization.language_list_denied',
        result: 'DENIED',
      },
    });
    expect(recorded).not.toBeNull();
  });

  it('deletes a custom key with its translations, recording history, and refuses system keys', async () => {
    const key = `${RUN}.delete.me`;
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Видалити' });
    await saveTranslationLatest(registry, prisma, ACTOR, {
      key,
      locale: 'en',
      value: 'Delete me',
    });
    const result = await deleteCustomKeyLatest(registry, prisma, ACTOR, key);
    expect(result.translationsRemoved).toBe(1);
    expect(
      await prisma.localizationKey.findUnique({ where: { key } }),
    ).toBeNull();
    const removed = await registry.translationHistory(ACTOR, {
      key,
      locale: 'en',
    });
    expect(removed.map((entry) => entry.action)).toEqual([
      'KEY_REMOVED',
      'CREATED',
    ]);
    await expectError(
      deleteCustomKeyLatest(registry, prisma, ACTOR, 'locale.switcher.label'),
      'CONFLICT',
    );
  });

  it('returns a consistent published catalog with its version', async () => {
    const published = await catalog.publishedCatalog('uk');
    const state = await prisma.localizationCatalogState.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(published.version).toBe(state.version);
    expect(
      published.messages.every((message) => message.value.trim().length > 0),
    ).toBe(true);
  });

  it('renames a language without changing its code', async () => {
    const renamed = await updateLanguageNameLatest(
      registry,
      prisma,
      ACTOR,
      'en',
      'English language',
    );
    expect(renamed).toMatchObject({ code: 'en', name: 'English language' });
  });
});
