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
import { PrismaService, type TransactionClient } from '../src/core/database';
import {
  ADMIN_SESSION_BOUNDARY,
  LocalizationError,
  sourceFingerprint,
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

  /** Saves with the key generation and source version current at call time. */
  const saveAt = async (
    actor: LocalizationActor,
    input: {
      key: string;
      locale: string;
      value: string;
      expected: ExpectedRevision | null;
    },
  ) => {
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key: input.key },
    });
    return registry.saveTranslation(actor, {
      ...input,
      keyGenerationId: row.id,
      sourceVersion: row.sourceVersion,
    });
  };

  /** The editor's preconditions for a translation of the key as it is now. */
  const keySnapshot = async (key: string) => {
    const row = await prisma.localizationKey.findUniqueOrThrow({
      where: { key },
    });
    return { keyGenerationId: row.id, sourceVersion: row.sourceVersion };
  };

  const translationTokenOf = async (key: string): Promise<ExpectedRevision> => {
    const row = await prisma.localizationTranslation.findFirstOrThrow({
      where: { key: { key } },
    });
    return { version: row.revision, generationId: row.id };
  };

  /** Blocks until a session waits on a lock held by a statement matching `pattern`. */
  const waitUntilBlocked = async (pattern: string) => {
    const deadline = Date.now() + 15_000;
    for (;;) {
      const rows = await prisma.$queryRaw<{ waiting: bigint }[]>`
        SELECT count(*)::bigint AS "waiting" FROM pg_stat_activity
        WHERE datname = current_database()
          AND wait_event_type = 'Lock'
          AND query LIKE ${pattern}`;
      if (Number(rows[0].waiting) > 0) return;
      if (Date.now() > deadline)
        throw new Error(`No session is blocked on ${pattern}.`);
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  };

  /**
   * Controlled interleaving: `acquire` takes locks and writes inside a
   * transaction that stays open. `act` starts the operation under test; the
   * test waits until it is blocked on a lock, then commits the holder.
   */
  const holdWhile = async <T>(
    acquire: (tx: TransactionClient) => Promise<void>,
    act: () => Promise<T>,
    blockedOn: string,
  ): Promise<PromiseSettledResult<T>> => {
    let markReady!: () => void;
    const ready = new Promise<void>((resolve) => (markReady = resolve));
    let commit!: () => void;
    const release = new Promise<void>((resolve) => (commit = resolve));
    const holder = prisma.$transaction(
      async (tx) => {
        await acquire(tx);
        markReady();
        await release;
      },
      { timeout: 60_000, maxWait: 10_000 },
    );
    await ready;
    const outcome = act().then(
      (value): PromiseSettledResult<T> => ({ status: 'fulfilled', value }),
      (reason: unknown): PromiseSettledResult<T> => ({
        status: 'rejected',
        reason,
      }),
    );
    await waitUntilBlocked(blockedOn);
    commit();
    await holder;
    return outcome;
  };

  /** The CONFLICT reason of a settled write; fails when the write succeeded. */
  const reasonOf = (outcome: PromiseSettledResult<unknown>) => {
    if (outcome.status !== 'rejected')
      throw new Error('expected a CONFLICT, but the write succeeded');
    expect(outcome.reason).toBeInstanceOf(LocalizationError);
    return (outcome.reason as LocalizationError).details?.reason;
  };

  /** Rows and sequences that a refused write must leave unchanged. */
  const footprint = async (key: string) => ({
    translations: await prisma.localizationTranslation.count({
      where: { key: { key } },
    }),
    history: await prisma.localizationTranslationHistory.count({
      where: { keyCode: key },
    }),
    audit: await prisma.auditRecord.count({ where: { actorId: ACTOR.id } }),
    catalog: await catalogVersion(),
  });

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
      saveAt(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        expected: null,
      }),
      saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Original',
      expected: null,
    });
    expect(
      await conflictReason(
        saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Neu',
      expected: null,
    });
    expect(
      await conflictReason(
        saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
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
    await saveAt(ACTOR, {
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

      // Translation save returns the refreshed read model; a stale source is a stable CONFLICT.
      const saveMutation =
        'mutation($i:SaveTranslationInput!){ saveLocalizationTranslation(input:$i){ version generationId status sourceVersion value } }';
      const snapshot = await keySnapshot(key);
      const saved = await send(saveMutation, {
        i: {
          key,
          locale: 'de-LC',
          value: 'Eins',
          expectedKeyGenerationId: snapshot.keyGenerationId,
          expectedSourceVersion: snapshot.sourceVersion,
        },
      });
      expect(saved.errors).toBeUndefined();
      const savedView = saved.data?.saveLocalizationTranslation as {
        generationId: string;
      };
      expect(saved.data?.saveLocalizationTranslation).toMatchObject({
        version: 1,
        status: 'FRESH',
        value: 'Eins',
        sourceVersion: snapshot.sourceVersion,
      });
      const newer = await registry.updateCustomKeySource(ACTOR, {
        key,
        sourceUk: 'Новіший текст',
        expected: await tokenOf(key),
      });
      const outdated = await send(saveMutation, {
        i: {
          key,
          locale: 'de-LC',
          value: 'Zwei',
          expectedKeyGenerationId: snapshot.keyGenerationId,
          expectedSourceVersion: snapshot.sourceVersion,
          expectedVersion: 1,
          expectedGenerationId: savedView.generationId,
        },
      });
      expect(outdated.errors?.[0]?.extensions).toMatchObject({
        code: 'CONFLICT',
        reason: 'SOURCE_CHANGED',
        expectedSourceVersion: snapshot.sourceVersion,
        currentSourceVersion: newer.sourceVersion,
      });
      // A literal mutation without the source version is refused at validation (400).
      const noSourceVersion = await request(httpApp.getHttpServer())
        .post('/api/graphql')
        .set(context.headers())
        .send({
          query: `mutation { saveLocalizationTranslation(input: {
            key: ${JSON.stringify(key)}, locale: "de-LC", value: "Drei",
            expectedKeyGenerationId: ${JSON.stringify(snapshot.keyGenerationId)}
          }) { value } }`,
        })
        .expect(400);
      expect(
        (noSourceVersion.body as GqlBody).errors?.[0]?.message ?? '',
      ).toMatch(/expectedSourceVersion/);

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
      saveAt(ACTOR, {
        key,
        locale: 'fr-FR',
        value: 'x',
        expected: null,
      }),
      'NOT_FOUND',
    );
    await expectCode(
      saveAt(ACTOR, {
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
  // ----- 20-22: lock order between translation writes and key deletion -------

  it('20. a delete waits for an in-flight translation save: history records the value actually removed', async () => {
    const key = await freshCustomKey('delorder');
    await saveAt(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    const translation = await prisma.localizationTranslation.findFirstOrThrow({
      where: { key: { key } },
    });
    const outcome = await holdWhile(
      async (tx) => {
        // A translation save's first two steps: shared key lock, then the row.
        await tx.$queryRaw`SELECT "id" FROM "localization_keys" WHERE "key" = ${key} FOR SHARE`;
        await tx.localizationTranslation.update({
          where: { id: translation.id },
          data: { value: 'Zwei', revision: { increment: 1 } },
        });
      },
      async () =>
        registry.deleteCustomKey(ACTOR, { key, expected: await tokenOf(key) }),
      '%localization_keys%FOR UPDATE%',
    );
    expect(outcome.status).toBe('fulfilled');
    const removed =
      await prisma.localizationTranslationHistory.findFirstOrThrow({
        where: { keyCode: key, action: 'KEY_REMOVED' },
      });
    expect(removed.previousValue).toBe('Zwei');
    expect(removed.sourceVersion).toBe(translation.sourceVersion);
  });

  it('21. a save racing a delete is refused as RECORD_DELETED and writes nothing', async () => {
    const key = await freshCustomKey('savedel');
    const before = await footprint(key);
    const snapshot = await keySnapshot(key);
    const outcome = await holdWhile(
      async (tx) => {
        await tx.localizationKey.delete({ where: { key } });
      },
      () =>
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Eins',
          ...snapshot,
          expected: null,
        }),
      '%localization_keys%FOR SHARE%',
    );
    expect(reasonOf(outcome)).toBe('RECORD_DELETED');
    expect(
      await prisma.localizationKey.findUnique({ where: { key } }),
    ).toBeNull();
    expect(await footprint(key)).toMatchObject({
      translations: before.translations,
      history: before.history,
      catalog: before.catalog,
    });
  });

  it('22. concurrent saves, removals and a key delete finish without a deadlock', async () => {
    for (let round = 0; round < 5; round += 1) {
      const key = await freshCustomKey(`dl${round}`);
      await saveAt(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        expected: null,
      });
      const snapshot = await keySnapshot(key);
      const translation = await translationTokenOf(key);
      const keyToken = await tokenOf(key);
      const results = await Promise.allSettled([
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Zwei',
          ...snapshot,
          expected: translation,
        }),
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Drei',
          ...snapshot,
          expected: translation,
        }),
        registry.removeTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          expected: translation,
        }),
        registry.deleteCustomKey(ACTOR, { key, expected: keyToken }),
      ]);
      // Only domain outcomes are acceptable: no deadlock, no raw database error.
      for (const result of results)
        if (result.status === 'rejected')
          expect(result.reason).toBeInstanceOf(LocalizationError);
      const survivor = await prisma.localizationKey.findUnique({
        where: { key },
      });
      const left = await prisma.localizationTranslation.count({
        where: { key: { key } },
      });
      if (survivor === null) expect(left).toBe(0);
    }
  });

  // ----- 23-29: source precondition (LOC-04F remediation) --------------------

  it('23. a translation prepared for an older source version is refused, with no side effects', async () => {
    const key = await freshCustomKey('srcpre');
    const first = await keySnapshot(key);
    await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Другий текст',
      expected: await tokenOf(key),
    });
    const before = await footprint(key);
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        ...first,
        expected: null,
      }),
    ).rejects.toMatchObject({
      code: 'CONFLICT',
      details: {
        reason: 'SOURCE_CHANGED',
        expectedSourceVersion: first.sourceVersion,
        currentSourceVersion: first.sourceVersion + 1,
      },
    });
    expect(await footprint(key)).toEqual(before);

    const created = await saveAt(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Zwei',
        ...first,
        expected: {
          version: created.version,
          generationId: created.generationId,
        },
      }),
    ).rejects.toMatchObject({ details: { reason: 'SOURCE_CHANGED' } });
    const stored = await prisma.localizationTranslation.findUniqueOrThrow({
      where: { id: created.generationId },
    });
    expect(stored.value).toBe('Eins');
  });

  it('24. a source update between reading and saving is refused as SOURCE_CHANGED; a fresh read saves FRESH', async () => {
    const key = await freshCustomKey('srcread');
    const read = await keySnapshot(key);
    await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Оновлений текст',
      expected: await tokenOf(key),
    });
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        ...read,
        expected: null,
      }),
    ).rejects.toMatchObject({
      details: {
        reason: 'SOURCE_CHANGED',
        currentSourceVersion: read.sourceVersion + 1,
      },
    });
    const saved = await saveAt(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      expected: null,
    });
    expect(saved).toMatchObject({
      status: 'FRESH',
      sourceVersion: read.sourceVersion + 1,
    });
  });

  it('25. a source change that commits while a save waits is seen by the save: SOURCE_CHANGED', async () => {
    const key = await freshCustomKey('srcrace');
    const read = await keySnapshot(key);
    const outcome = await holdWhile(
      async (tx) => {
        // The statement updateCustomKeySource runs, held open until released.
        const row = await tx.localizationKey.findUniqueOrThrow({
          where: { key },
        });
        const won = await tx.localizationKey.updateMany({
          where: { id: row.id, revision: row.revision },
          data: {
            sourceUk: 'Змінений текст',
            sourceHash: sourceFingerprint('Змінений текст'),
            sourceVersion: { increment: 1 },
            revision: { increment: 1 },
          },
        });
        expect(won.count).toBe(1);
      },
      () =>
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Eins',
          ...read,
          expected: null,
        }),
      '%localization_keys%FOR SHARE%',
    );
    expect(reasonOf(outcome)).toBe('SOURCE_CHANGED');
    expect(
      await prisma.localizationTranslation.count({ where: { key: { key } } }),
    ).toBe(0);
  });

  it('26. a retirement or a registry sync change that commits while a save waits refuses the save', async () => {
    const key = await freshCustomKey('retire');
    const read = await keySnapshot(key);
    const retired = await holdWhile(
      async (tx) => {
        await tx.localizationKey.update({
          where: { key },
          data: { retiredAt: new Date(), revision: { increment: 1 } },
        });
      },
      () =>
        registry.saveTranslation(ACTOR, {
          key,
          locale: 'de-LC',
          value: 'Eins',
          ...read,
          expected: null,
        }),
      '%localization_keys%FOR SHARE%',
    );
    expect(retired.status).toBe('rejected');
    expect((retired as PromiseRejectedResult).reason).toMatchObject({
      code: 'CONFLICT',
      message: 'Key is retired.',
      details: { reason: 'KEY_RETIRED' },
    });

    const synced = nextKey('syncchg');
    await registry.createCustomKey(ACTOR, {
      key: synced,
      sourceUk: 'Вихідний текст',
    });
    const syncRead = await keySnapshot(synced);
    const outcome = await holdWhile(
      async (tx) => {
        // The change sync makes to a changed source: sourceVersion and revision move.
        const row = await tx.localizationKey.findUniqueOrThrow({
          where: { key: synced },
        });
        await tx.localizationKey.updateMany({
          where: { id: row.id, revision: row.revision },
          data: {
            sourceUk: 'Синхронізований текст',
            sourceHash: sourceFingerprint('Синхронізований текст'),
            sourceVersion: { increment: 1 },
            revision: { increment: 1 },
          },
        });
      },
      () =>
        registry.saveTranslation(ACTOR, {
          key: synced,
          locale: 'de-LC',
          value: 'Eins',
          ...syncRead,
          expected: null,
        }),
      '%localization_keys%FOR SHARE%',
    );
    expect(reasonOf(outcome)).toBe('SOURCE_CHANGED');
  });

  it('27. a context change is not a source change: a save prepared before it still succeeds and is FRESH', async () => {
    const key = await freshCustomKey('ctxsave');
    const read = await keySnapshot(key);
    await registry.updateKeyContext(ACTOR, {
      key,
      context: 'Заголовок',
      expected: await tokenOf(key),
    });
    const saved = await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      ...read,
      expected: null,
    });
    expect(saved).toMatchObject({
      status: 'FRESH',
      sourceVersion: read.sourceVersion,
    });
  });

  it('28. A→B→A: a translation prepared for the first A is refused and never FRESH; the current version saves FRESH', async () => {
    const key = await freshCustomKey('abasrc', 'Сторінка A');
    const first = await keySnapshot(key);
    await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      ...first,
      expected: null,
    });
    await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Сторінка B',
      expected: await tokenOf(key),
    });
    await registry.updateCustomKeySource(ACTOR, {
      key,
      sourceUk: 'Сторінка A',
      expected: await tokenOf(key),
    });
    // The text is A again, but the translation was prepared for the first A.
    const stale = await registry.getKey(ACTOR, key);
    expect(stale.translations[0]).toMatchObject({ status: 'STALE' });
    const tokenNow = await translationTokenOf(key);
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        ...first,
        expected: tokenNow,
      }),
    ).rejects.toMatchObject({
      details: {
        reason: 'SOURCE_CHANGED',
        currentSourceVersion: first.sourceVersion + 2,
      },
    });
    const current = await keySnapshot(key);
    const saved = await registry.saveTranslation(ACTOR, {
      key,
      locale: 'de-LC',
      value: 'Eins',
      ...current,
      expected: tokenNow,
    });
    expect(saved).toMatchObject({
      status: 'FRESH',
      sourceVersion: first.sourceVersion + 2,
    });
  });

  it('29. a save for a deleted key is RECORD_DELETED; for a recreated key with the old id, GENERATION_CHANGED', async () => {
    const key = nextKey('recreate');
    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Початкове' });
    const old = await keySnapshot(key);
    await registry.deleteCustomKey(ACTOR, {
      key,
      expected: await tokenOf(key),
    });
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        ...old,
        expected: null,
      }),
    ).rejects.toMatchObject({ details: { reason: 'RECORD_DELETED' } });

    await registry.createCustomKey(ACTOR, { key, sourceUk: 'Початкове' });
    const recreated = await keySnapshot(key);
    expect(recreated.keyGenerationId).not.toBe(old.keyGenerationId);
    await expect(
      registry.saveTranslation(ACTOR, {
        key,
        locale: 'de-LC',
        value: 'Eins',
        ...old,
        expected: null,
      }),
    ).rejects.toMatchObject({
      details: {
        reason: 'GENERATION_CHANGED',
        currentGenerationId: recreated.keyGenerationId,
      },
    });
    expect(
      await prisma.localizationTranslation.count({ where: { key: { key } } }),
    ).toBe(0);
  });
});
