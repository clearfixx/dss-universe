import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';
import { LocalizationCatalogService } from '../src/modules/localization/infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../src/modules/localization/infrastructure/localization-registry.service';
import { LocalizationError } from '../src/modules/localization/domain/localization.rules';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';

const ACTOR = {
  id: 'loc-e2e-actor',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
  ],
};

describe('Localization registry (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let registry: LocalizationRegistryService;
  let catalog: LocalizationCatalogService;
  const previousFlag = process.env.LOCALIZATION_ADMIN_ENABLED;

  beforeAll(async () => {
    process.env.LOCALIZATION_ADMIN_ENABLED = 'true';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    registry = app.get(LocalizationRegistryService);
    catalog = app.get(LocalizationCatalogService);
  });

  afterAll(async () => {
    if (!app) return;
    await prisma.localizationTranslation.deleteMany({
      where: {
        key: { key: { in: ['news.feed.title', 'locale.default.badge'] } },
      },
    });
    await prisma.localizationKey.deleteMany({
      where: { key: 'news.feed.title' },
    });
    await prisma.localizationLanguage.deleteMany({ where: { code: 'en' } });
    await prisma.auditRecord.deleteMany({ where: { actorId: ACTOR.id } });
    await app.close();
    if (previousFlag === undefined)
      delete process.env.LOCALIZATION_ADMIN_ENABLED;
    else process.env.LOCALIZATION_ADMIN_ENABLED = previousFlag;
  });

  const expectError = (promise: Promise<unknown>, code: string) =>
    expect(promise).rejects.toMatchObject({ code });

  it('keeps Ukrainian active and primary and refuses to deactivate it', async () => {
    const uk = await prisma.localizationLanguage.findUniqueOrThrow({
      where: { code: 'uk' },
    });
    expect(uk).toMatchObject({ isActive: true, isPrimary: true });
    await expectError(
      registry.setLanguageActive(ACTOR, 'uk', false),
      'INVALID_INPUT',
    );
  });

  it('syncs bundled system keys idempotently and does not bump the version twice', async () => {
    await catalog.syncSystemKeys(ACTOR, SYSTEM_MESSAGES_UK);
    const before = await prisma.localizationCatalogState.findUniqueOrThrow({
      where: { id: 1 },
    });
    const second = await catalog.syncSystemKeys(ACTOR, SYSTEM_MESSAGES_UK);
    const after = await prisma.localizationCatalogState.findUniqueOrThrow({
      where: { id: 1 },
    });
    expect(second).toEqual({ created: 0, updated: 0, retired: 0, restored: 0 });
    expect(after.version).toBe(before.version);
  });

  it('publishes a fresh Ukrainian translation and hides it once the bundled source changes', async () => {
    const key = 'locale.default.badge';
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'uk',
      value: 'Основна мова',
    });
    const published = await catalog.publishedCatalog('uk');
    expect(published.messages).toContainEqual({
      key,
      value: 'Основна мова',
    });

    const changed = { ...SYSTEM_MESSAGES_UK, [key]: 'Основна мова сайту' };
    const synced = await catalog.syncSystemKeys(ACTOR, changed);
    expect(synced.updated).toBe(1);
    const stale = await catalog.publishedCatalog('uk');
    expect(stale.messages.map((m) => m.key)).not.toContain(key);

    await catalog.syncSystemKeys(ACTOR, SYSTEM_MESSAGES_UK);
    const restored = await catalog.publishedCatalog('uk');
    expect(restored.messages.map((m) => m.key)).toContain(key);
  });

  it('blocks activation of non-Ukrainian languages on the server', async () => {
    await registry.createLanguage(ACTOR, { code: 'en', name: 'English' });
    await expectError(
      registry.setLanguageActive(ACTOR, 'en', true),
      'CONFLICT',
    );
    await expectError(
      registry.saveTranslation(ACTOR, {
        key: 'locale.default.badge',
        locale: 'en',
        value: 'Default',
      }),
      'CONFLICT',
    );
  });

  it('validates custom keys and changes their source with a version bump', async () => {
    const created = await registry.createCustomKey(ACTOR, {
      key: 'news.feed.title',
      sourceUk: 'Стрічка новин',
    });
    expect(created).toMatchObject({
      origin: 'CUSTOM',
      namespace: 'news',
      sourceVersion: 1,
    });
    await expectError(
      registry.createCustomKey(ACTOR, {
        key: 'news.feed.title',
        sourceUk: 'Інше',
      }),
      'CONFLICT',
    );
    await expectError(
      registry.createCustomKey(ACTOR, { key: 'Bad.Key', sourceUk: 'x' }),
      'INVALID_INPUT',
    );
    await expectError(
      registry.createCustomKey(ACTOR, {
        key: 'news.bad',
        sourceUk: '<b>x</b>',
      }),
      'INVALID_INPUT',
    );
    const changed = await registry.updateCustomKeySource(ACTOR, {
      key: 'news.feed.title',
      sourceUk: 'Стрічка',
    });
    expect(changed.sourceVersion).toBe(2);
    await expectError(
      registry.updateCustomKeySource(ACTOR, {
        key: 'locale.default.badge',
        sourceUk: 'Змінено',
      }),
      'CONFLICT',
    );
  });

  it('refuses translations that do not match the source and records audit without values', async () => {
    await expectError(
      registry.saveTranslation(ACTOR, {
        key: 'news.feed.title',
        locale: 'uk',
        value: '   ',
      }),
      'INVALID_INPUT',
    );
    await registry.saveTranslation(ACTOR, {
      key: 'news.feed.title',
      locale: 'uk',
      value: 'Стрічка',
    });
    const audit = await prisma.auditRecord.findFirst({
      where: { action: 'localization.translation_saved', actorId: ACTOR.id },
    });
    expect(audit).not.toBeNull();
    expect(JSON.stringify(audit?.metadata)).not.toContain('Стрічка');
  });

  it('refuses to delete Ukrainian and system keys at the database level', async () => {
    await expectError(registry.deleteLanguage(ACTOR, 'uk'), 'INVALID_INPUT');
    await expect(
      prisma.localizationKey.delete({
        where: { key: 'locale.default.badge' },
      }),
    ).rejects.toThrow('System localization key cannot be deleted');
  });

  it('deletes an inactive unused language and reports the removal', async () => {
    await expect(registry.deleteLanguage(ACTOR, 'en')).resolves.toBe(true);
    await expectError(catalog.publishedCatalog('en'), 'NOT_FOUND');
  });

  it('blocks every administrative operation while the gate is closed', async () => {
    process.env.LOCALIZATION_ADMIN_ENABLED = 'false';
    try {
      await expectError(registry.listLanguages(ACTOR), 'ACCESS_DENIED');
      await expectError(
        registry.createCustomKey(ACTOR, { key: 'news.x', sourceUk: 'x' }),
        'ACCESS_DENIED',
      );
    } finally {
      process.env.LOCALIZATION_ADMIN_ENABLED = 'true';
    }
  });

  it('requires the matching permission for each write', async () => {
    await expectError(
      registry.saveTranslation(
        { id: ACTOR.id, permissions: ['localization.keys.manage'] },
        { key: 'locale.default.badge', locale: 'uk', value: 'x' },
      ),
      'ACCESS_DENIED',
    );
  });

  it('exposes LocalizationError as the typed failure', () => {
    expect(new LocalizationError('NOT_FOUND', 'x').code).toBe('NOT_FOUND');
  });
});
