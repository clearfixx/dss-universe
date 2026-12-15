/**
 * LOC-04F acceptance tests on real PostgreSQL. Concurrency is proven with
 * simultaneous calls, not with mocked repositories: the conditional writes
 * decide the winner, and the database is the only authority.
 */
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';
import { AppModule } from '../src/app.module';
import { AuditWriterService } from '../src/core/audit';
import { PrismaService } from '../src/core/database';
import {
  ADMIN_SESSION_BOUNDARY,
  LocalizationError,
  type ExpectedRevision,
  type LocalizationActor,
} from '../src/modules/localization/domain/localization.rules';
import { LocalizationCatalogService } from '../src/modules/localization/infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from '../src/modules/localization/infrastructure/localization-registry.service';
import { syncSystemKeys } from '../src/modules/localization/infrastructure/system-key-sync';
import { AdminSessionBoundaryImpl } from '../src/modules/localization/infrastructure/admin-session-boundary.impl';
import { AllowingTestAdminSession } from './support/allowing-admin-session';
import { seedLocalizationKeys } from '../prisma/seed/localization-keys.seed';
import { createAdministrativeContext } from './helpers/admin-session.fixture';

jest.setTimeout(180_000);

const RUN = `e2elocc${Date.now()}`;
const ACTOR: LocalizationActor = {
  id: 'loc-conc-actor',
  permissions: [
    'localization.languages.manage',
    'localization.keys.manage',
    'localization.translations.manage',
    'localization.history.read',
  ],
};
const NO_PERMISSIONS: LocalizationActor = {
  id: 'loc-conc-none',
  permissions: [],
};
const BADGE = 'locale.default.badge';

type GqlBody = {
  data?: Record<string, unknown> | null;
  errors?: { message: string; extensions?: Record<string, unknown> }[];
};

const ALL_LOCALIZATION_PERMISSIONS = [
  'localization.languages.manage',
  'localization.keys.manage',
  'localization.translations.manage',
  'localization.history.read',
];

let seq = 0;
const nextKey = (label: string) => `${RUN}.${label}${++seq}`;

describe('Localization optimistic concurrency (LOC-04F, e2e)', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let registry: LocalizationRegistryService;
  let catalog: LocalizationCatalogService;
  let audit: AuditWriterService;

  beforeAll(async () => {
    const module = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_SESSION_BOUNDARY)
      .useClass(AllowingTestAdminSession)
      .compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);
    registry = app.get(LocalizationRegistryService);
    catalog = app.get(LocalizationCatalogService);
    audit = app.get(AuditWriterService);
    await seedLocalizationKeys(prisma);
    await prisma.localizationTranslation.deleteMany({
      where: { language: { code: { in: ['de-LC'] } } },
    });
    await prisma.localizationLanguage.deleteMany({ where: { code: 'de-LC' } });
    await registry.createLanguage(ACTOR, {
      code: 'de-LC',
      name: 'German test',
    });
  });

  afterAll(async () => {
    if (!app) return;
    await prisma.localizationKey.deleteMany({ where: { namespace: RUN } });
    await prisma.localizationTranslation.deleteMany({
      where: { language: { code: 'de-LC' } },
    });
    await prisma.localizationLanguage.deleteMany({ where: { code: 'de-LC' } });
    await prisma.auditRecord.deleteMany({
      where: { actorId: { in: [ACTOR.id, NO_PERMISSIONS.id] } },
    });
    await app.close();
  });

  const tokenOf = async (key: string): Promise<ExpectedRevision> => {
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    return { version: row.revision, generationId: row.id };
  };

  const languageToken = async (code: string): Promise<ExpectedRevision> => {
    const row = await prisma.localizationLanguage.findUniqueOrThrow({
      where: { normalizedCode: code.toLowerCase() },
    });
    return { version: row.revision, generationId: row.id };
  };

  const catalogVersion = async () =>
    (
      await prisma.localizationCatalogState.findUniqueOrThrow({
        where: { id: 1 },
      })
    ).version;

  const expectCode = async (promise: Promise<unknown>, code: string) =>
    expect(promise).rejects.toMatchObject({ code });

  const conflictReason = async (promise: Promise<unknown>) => {
    try {
      await promise;
    } catch (error) {
      expect(error).toBeInstanceOf(LocalizationError);
      const failure = error as LocalizationError;
      expect(failure.code).toBe('CONFLICT');
      return failure.details?.reason;
    }
    throw new Error('expected a CONFLICT, but the write succeeded');
  };

  async function freshCustomKey(
    label: string,
    source = 'Початкове',
  ): Promise<string> {
    const key = nextKey(label);
    await registry.createCustomKey(ACTOR, { key, sourceUk: source });
    return key;
  }

  // ----- 1-4: revision contract on a single key -------------------------------

  it('1. updates with the current token and increments the revision exactly once', async () => {
    const key = await freshCustomKey('ok');
    const before = await tokenOf(key);
    const updated = await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Оновлене',
      expected: before,
    });
    expect(updated.revision).toBe(before.version + 1);
    expect(updated.sourceVersion).toBeGreaterThan(0);
    // The fresh token from the new row works for the next change.
    await registry.updateKeyContext(ACTOR, {
      key,
      context: 'UI',
      expected: await tokenOf(key),
    });
  });

  it('2. refuses a stale token and reports the current and expected versions', async () => {
    const key = await freshCustomKey('stale');
    const stale = await tokenOf(key);
    await registry.updateKeyContext(ACTOR, {
      key,
      context: 'A',
      expected: stale,
    });
    let caught: LocalizationError | undefined;
    try {
      await registry.updateKeyContext(ACTOR, {
        key,
        context: 'B',
        expected: stale,
      });
    } catch (error) {
      caught = error as LocalizationError;
    }
    expect(caught?.code).toBe('CONFLICT');
    expect(caught?.details).toMatchObject({
      reason: 'STALE_VERSION',
      expectedVersion: stale.version,
      currentVersion: stale.version + 1,
      currentGenerationId: stale.generationId,
    });
  });

  it('3. lets exactly one of two simultaneous updates win', async () => {
    const key = await freshCustomKey('race');
    const token = await tokenOf(key);
    const results = await Promise.allSettled([
      registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Перший',
        expected: token,
      }),
      registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Другий',
        expected: token,
      }),
    ]);
    const won = results.filter((r) => r.status === 'fulfilled');
    const lost = results.filter((r) => r.status === 'rejected');
    expect(won).toHaveLength(1);
    expect(lost).toHaveLength(1);
    expect(lost[0].reason).toMatchObject({
      code: 'CONFLICT',
    });
    expect((await tokenOf(key)).version).toBe(token.version + 1);
  });

  it('4. serialises concurrent source and context changes on one key boundary', async () => {
    const key = await freshCustomKey('boundary');
    const token = await tokenOf(key);
    const results = await Promise.allSettled([
      registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Джерело',
        expected: token,
      }),
      registry.updateKeyContext(ACTOR, {
        key,
        context: 'Контекст',
        expected: token,
      }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect((await tokenOf(key)).version).toBe(token.version + 1);
  });

  // ----- 5-7: translations, delete and ABA -----------------------------------

  it('5. refuses a second concurrent creation of the same translation', async () => {
    const key = await freshCustomKey('create');
    const results = await Promise.allSettled([
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        expected: null,
      }),
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Zwei',
        expected: null,
      }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const loser = results.find(
      (r) => r.status === 'rejected',
    ) as PromiseRejectedResult;
    expect(loser.reason).toMatchObject({ code: 'CONFLICT' });
    expect(
      await prisma.localizationTranslation.count({
        where: { key: { key }, language: { code: 'de-LC' } },
      }),
    ).toBe(1);
  });

  it('6. never overwrites an existing translation without a token', async () => {
    const key = await freshCustomKey('nooverwrite');
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Original',
      expected: null,
    });
    expect(
      await conflictReason(
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Verlust',
          expected: null,
        }),
      ),
    ).toBe('ALREADY_EXISTS');
    const row = await prisma.localizationTranslation.findFirstOrThrow({
      where: { key: { key }, language: { code: 'de-LC' } },
    });
    expect(row.value).toBe('Original');
  });

  it('7. an update racing a delete ends in exactly one consistent outcome', async () => {
    const key = await freshCustomKey('updel');
    const token = await tokenOf(key);
    const results = await Promise.allSettled([
      registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Оновлене',
        expected: token,
      }),
      registry.deleteCustomKey(ACTOR, { key, expected: token }),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const remains = await prisma.localizationKey.findUnique({ where: { key } });
    if (results[0].status === 'fulfilled') {
      expect(remains?.revision).toBe(token.version + 1);
    } else {
      expect(remains).toBeNull();
    }
  });

  it('8. ABA: a token from a deleted key never matches its recreation', async () => {
    const key = await freshCustomKey('aba');
    const old = await tokenOf(key);
    await registry.deleteCustomKey(ACTOR, { key, expected: old });
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Новий' });
    const recreated = await tokenOf(key);
    expect(recreated.version).toBe(old.version); // same revision number on purpose
    expect(recreated.generationId).not.toBe(old.generationId);
    expect(
      await conflictReason(
        registry.updateKeyContext(ACTOR, {
          key,
          context: 'Старий',
          expected: old,
        }),
      ),
    ).toBe('GENERATION_CHANGED');
  });

  it('9. ABA for translations: a removed and recreated translation refuses the old token', async () => {
    const key = await freshCustomKey('abatr');
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    const row = await prisma.localizationTranslation.findFirstOrThrow({
      where: { key: { key }, language: { code: 'de-LC' } },
    });
    const old: ExpectedRevision = {
      version: row.revision,
      generationId: row.id,
    };
    await registry.removeTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      expected: old,
    });
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Neu',
      expected: null,
    });
    expect(
      await conflictReason(
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Alt',
          expected: old,
        }),
      ),
    ).toBe('GENERATION_CHANGED');
  });

  // ----- 8-10: generation change, sync and idempotence -----------------------

  it('10. a real system key change from sync invalidates older tokens; idempotent sync does not', async () => {
    const run = (bundle: Record<string, string>) =>
      prisma.$transaction((tx) => syncSystemKeys(tx, audit, bundle));
    const original = { ...SYSTEM_MESSAGES_UK };
    await run(original); // normalise any earlier drift before measuring
    const revisionsBefore = new Map(
      (
        await prisma.localizationKey.findMany({
          where: { origin: 'SYSTEM' },
          select: { id: true, revision: true },
        })
      ).map((row) => [row.id, row.revision]),
    );
    const token = await tokenOf(BADGE);

    // Idempotent: the same bundle changes nothing, no revision moves.
    const idle = await run(original);
    expect(idle).toEqual({ created: 0, updated: 0, retired: 0, restored: 0 });
    for (const row of await prisma.localizationKey.findMany({
      where: { origin: 'SYSTEM' },
      select: { id: true, revision: true },
    })) {
      expect(row.revision).toBe(revisionsBefore.get(row.id));
    }

    // Real change of the system key: the earlier token becomes invalid.
    try {
      await run({ ...original, [BADGE]: 'Змінено синхронізацією' });
      expect(
        await conflictReason(
          registry.updateKeyContext(ACTOR, {
            key: BADGE,
            context: 'x',
            expected: token,
          }),
        ),
      ).toBe('STALE_VERSION');
    } finally {
      await run(original);
    }
  });

  // ----- 11-14: atomic side effects, history, freshness, catalog ------------

  it('11. a conflict leaves no trace: no revision, history, audit or catalog change', async () => {
    const key = await freshCustomKey('notrace');
    const token = await tokenOf(key);
    await registry.updateKeyContext(ACTOR, {
      key,
      context: 'bump',
      expected: token,
    });
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    const catalogBefore = await catalogVersion();
    const historyBefore = await prisma.localizationTranslationHistory.count({
      where: { keyCode: key },
    });
    const auditBefore = await prisma.auditRecord.count({
      where: { targetId: row.id },
    });
    await expectCode(
      registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Не має бути',
        expected: token,
      }),
      'CONFLICT',
    );
    const after = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    expect(after.revision).toBe(row.revision);
    expect(after.sourceUk).toBe('Початкове');
    expect(await catalogVersion()).toBe(catalogBefore);
    expect(
      await prisma.localizationTranslationHistory.count({
        where: { keyCode: key },
      }),
    ).toBe(historyBefore);
    expect(
      await prisma.auditRecord.count({ where: { targetId: row.id } }),
    ).toBe(auditBefore);
  });

  it('12. a successful translation save appends exactly one history row and one audit record', async () => {
    const key = await freshCustomKey('hist');
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    const row = await prisma.localizationTranslation.findFirstOrThrow({
      where: { key: { key }, language: { code: 'de-LC' } },
    });
    const token: ExpectedRevision = {
      version: row.revision,
      generationId: row.id,
    };
    const historyBefore = await prisma.localizationTranslationHistory.count({
      where: { keyCode: key, languageCode: 'de-LC' },
    });
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Zwei',
      expected: token,
    });
    expect(
      await prisma.localizationTranslationHistory.count({
        where: { keyCode: key, languageCode: 'de-LC' },
      }),
    ).toBe(historyBefore + 1);
    const latest = await prisma.localizationTranslationHistory.findFirstOrThrow(
      {
        where: { keyCode: key, languageCode: 'de-LC' },
        orderBy: { createdAt: 'desc' },
      },
    );
    expect(latest).toMatchObject({
      action: 'UPDATED',
      previousValue: 'Eins',
      newValue: 'Zwei',
    });
  });

  it('13. translation freshness is kept: a source change stales translations, a context change does not', async () => {
    const key = await freshCustomKey('fresh');
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    const translationBefore =
      await prisma.localizationTranslation.findFirstOrThrow({
        where: { key: { key }, language: { code: 'de-LC' } },
      });
    await registry.updateKeyContext(ACTOR, {
      key,
      context: 'Тільки опис',
      expected: await tokenOf(key),
    });
    const afterContext = await prisma.localizationTranslation.findUniqueOrThrow(
      {
        where: { id: translationBefore.id },
      },
    );
    expect(afterContext.sourceVersion).toBe(translationBefore.sourceVersion);
    expect(afterContext.revision).toBe(translationBefore.revision);
    await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Інше джерело',
      expected: await tokenOf(key),
    });
    const keyRow = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    const stale = await prisma.localizationTranslation.findUniqueOrThrow({
      where: { id: translationBefore.id },
    });
    expect(stale.sourceVersion).toBe(translationBefore.sourceVersion);
    expect(keyRow.sourceVersion).toBe(translationBefore.sourceVersion + 1);
    const view = await registry.getKey(ACTOR, key);
    expect(view.translations.find((t) => t.locale === 'de-LC')?.status).toBe(
      'STALE',
    );
  });

  it('14. catalog version moves once per publishable change and not on a conflict', async () => {
    const before = await catalogVersion();
    await registry.updateLanguageName(
      ACTOR,
      'de-LC',
      'German test 2',
      await languageToken('de-LC'),
    );
    expect(await catalogVersion()).toBe(before + 1);
    await expectCode(
      registry.updateLanguageName(ACTOR, 'de-LC', 'Stale', {
        version: 1,
        generationId: 'wrong',
      }),
      'CONFLICT',
    );
    expect(await catalogVersion()).toBe(before + 1);
    // The published snapshot still reflects the committed state.
    const snapshot = await catalog.publishedCatalog('uk');
    expect(snapshot.version).toBeGreaterThanOrEqual(before + 1);
  });

  // ----- 15-18: permissions, elevation, default deny, error codes -----------

  it('15. refuses a mutation without the permission (ACCESS_DENIED)', async () => {
    const key = await freshCustomKey('perm');
    await expectCode(
      registry.updateCustomKeySource(NO_PERMISSIONS, {
        key,
        sourceUk: 'Ні',
        expected: await tokenOf(key),
      }),
      'ACCESS_DENIED',
    );
  });

  it('16. refuses a mutation without administrative elevation over HTTP', async () => {
    const http = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_SESSION_BOUNDARY)
      .useClass(AdminSessionBoundaryImpl)
      .compile();
    const httpApp: INestApplication<App> = http.createNestApplication();
    httpApp.setGlobalPrefix('api');
    await httpApp.init();
    try {
      const context = await createAdministrativeContext(httpApp, prisma, {
        permissions: ALL_LOCALIZATION_PERMISSIONS,
        elevated: false,
      });
      const key = await freshCustomKey('elev');
      const response = await request(httpApp.getHttpServer())
        .post('/api/graphql')
        .set(context.headers())
        .send({
          query: `mutation($k:String!,$s:String!,$v:Int!,$g:ID!){ updateLocalizationKeySource(key:$k,sourceUk:$s,expectedVersion:$v,expectedGenerationId:$g){ key } }`,
          variables: { k: key, s: 'Ні', v: 1, g: 'x' },
        })
        .expect(200);
      expect((response.body as GqlBody).errors?.[0]?.extensions?.code).toBe(
        'ADMIN_ELEVATION_REQUIRED',
      );
      expect(
        (await prisma.localizationKey.findUniqueOrThrow({ where: { key } }))
          .sourceUk,
      ).toBe('Початкове');
    } finally {
      await httpApp.close();
    }
  });

  it('19. GraphQL contract: tokens in reads, a stable CONFLICT with versions, and a required token', async () => {
    const http = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(ADMIN_SESSION_BOUNDARY)
      .useClass(AdminSessionBoundaryImpl)
      .compile();
    const httpApp: INestApplication<App> = http.createNestApplication();
    httpApp.setGlobalPrefix('api');
    await httpApp.init();
    try {
      const context = await createAdministrativeContext(httpApp, prisma, {
        permissions: ALL_LOCALIZATION_PERMISSIONS,
        elevated: true,
      });
      const send = async (
        query: string,
        variables: Record<string, unknown>,
      ): Promise<GqlBody> => {
        const response = await request(httpApp.getHttpServer())
          .post('/api/graphql')
          .set(context.headers())
          .send({ query, variables })
          .expect(200);
        return response.body as GqlBody;
      };
      const key = await freshCustomKey('gql');

      const read = await send(
        'query($f:KeyFilterInput){ adminLocalizationKeys(filter:$f){ items { key version generationId } } }',
        { f: { namespace: RUN } },
      );
      const page = read.data?.adminLocalizationKeys as {
        items: { key: string; version: number; generationId: string }[];
      };
      const item = page.items.find((row) => row.key === key);
      const token = await tokenOf(key);
      expect(item).toMatchObject({
        version: token.version,
        generationId: token.generationId,
      });

      const mutation =
        'mutation($k:String!,$s:String!,$v:Int!,$g:ID!){ updateLocalizationKeySource(key:$k,sourceUk:$s,expectedVersion:$v,expectedGenerationId:$g){ key version } }';
      const won = await send(mutation, {
        k: key,
        s: 'Через GraphQL',
        v: token.version,
        g: token.generationId,
      });
      expect(won.errors).toBeUndefined();
      expect(
        (
          won.data?.updateLocalizationKeySource as {
            version: number;
          }
        ).version,
      ).toBe(token.version + 1);

      const stale = await send(mutation, {
        k: key,
        s: 'Застаріло',
        v: token.version,
        g: token.generationId,
      });
      expect(stale.errors?.[0]?.extensions).toMatchObject({
        code: 'CONFLICT',
        reason: 'STALE_VERSION',
        expectedVersion: token.version,
        currentVersion: token.version + 1,
        currentGenerationId: token.generationId,
      });

      // The token is mandatory: a mutation without it is refused by the schema.
      const missing = await request(httpApp.getHttpServer())
        .post('/api/graphql')
        .set(context.headers())
        .send({
          query:
            'mutation($k:String!,$s:String!){ updateLocalizationKeySource(key:$k,sourceUk:$s){ key } }',
          variables: { k: key, s: 'Без токена' },
        })
        .expect(400);
      expect((missing.body as GqlBody).errors?.[0]?.message ?? '').toMatch(
        /expected(Version|GenerationId)/,
      );
    } finally {
      await httpApp.close();
    }
  });

  it('17. production default deny: the unwired boundary refuses every mutation', async () => {
    const production = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    try {
      const service = production.get(LocalizationRegistryService);
      const key = await freshCustomKey('deny');
      await expectCode(
        service.updateCustomKeySource(ACTOR, {
          key,
          sourceUk: 'Ні',
          expected: await tokenOf(key),
        }),
        'ACCESS_DENIED',
      );
    } finally {
      await production.close();
    }
  });

  it('18. separates CONFLICT, NOT_FOUND, INVALID_INPUT and ACCESS_DENIED', async () => {
    const key = await freshCustomKey('codes');
    await expectCode(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'fr-FR',
        value: 'x',
        expected: null,
      }),
      'NOT_FOUND',
    );
    await expectCode(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: '   ',
        expected: null,
      }),
      'INVALID_INPUT',
    );
    const deleted = await freshCustomKey('gone');
    const token = await tokenOf(deleted);
    await registry.deleteCustomKey(ACTOR, { key: deleted, expected: token });
    expect(
      await conflictReason(
        registry.updateCustomKeySource(ACTOR, {
          key: deleted,
          sourceUk: 'Ні',
          expected: token,
        }),
      ),
    ).toBe('RECORD_DELETED');
    await expectCode(
      registry.updateCustomKeySource(NO_PERMISSIONS, {
        key,
        sourceUk: 'Ні',
        expected: await tokenOf(key),
      }),
      'ACCESS_DENIED',
    );
  });
});
