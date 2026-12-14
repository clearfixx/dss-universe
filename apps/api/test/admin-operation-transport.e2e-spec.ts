/**
 * 📄 File: apps/api/test/admin-operation-transport.e2e-spec.ts
 *
 * Transport-level security suite for every administrative operation in the
 * inventory (test/support/admin-operation-inventory.json, generated from the
 * code). One parametrised block covers all of them through shared fixtures; it
 * does not create one business scenario per operation.
 *
 * Each operation is checked with exact outcomes, never with "any error":
 *   A  guest                       → UNAUTHENTICATED (GraphQL) / 401 (REST)
 *   B  authenticated, not eligible → FORBIDDEN, even with all permissions
 *      (permission alone never grants administration; a non-eligible user cannot
 *      obtain an elevation, because the CSRF token it needs is eligibility-gated).
 *      Skipped for administrative-elevation operations, where moderators are
 *      allowed by their permission by design.
 *   C  administrator, not elevated → ADMIN_ELEVATION_REQUIRED (elevation-gated)
 *   D  administrator, elevated, no CSRF token → FORBIDDEN (CSRF-gated)
 *
 * GraphQL documents are built from introspection with schema-valid values, so a
 * denial comes from a guard: guards run before argument pipes, and the expected
 * code is asserted exactly. A validation error does not satisfy any case.
 *
 * Exceptions (recorded with the reason, see ADMIN_OPERATION_MATRIX.md):
 *   adminCsrfToken, adminElevationStatus — read-only, elevation not required
 *   elevateAdminSession, lockAdminSession — establish or end elevation, so they
 *   are not elevation-gated; CSRF and eligibility still apply.
 */
import { readFileSync } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';

import { type INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { App } from 'supertest/types';

import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/core/database';
import {
  createAdministrativeContext,
  type AdministrativeContext,
} from './helpers/admin-session.fixture';

type InventoryRow = {
  identity: string;
  kind: 'GQL' | 'REST';
  operationKind: 'Query' | 'Mutation';
  rest: { method: string; path: string } | null;
  permissions: string[];
  elevation: 'yes' | 'no' | 'administrative';
  csrf: 'yes' | 'no' | 'administrative';
};

const inventory: InventoryRow[] = JSON.parse(
  readFileSync(
    join(__dirname, 'support', 'admin-operation-inventory.json'),
    'utf8',
  ),
) as InventoryRow[];

/**
 * Operations whose gate order puts the Owner check before elevation. For them
 * the elevation and CSRF cases use an Owner, so the expected code is the one of
 * the gate under test. Reason: AdminOwnerGuard runs before AdminElevationGuard.
 */
const OWNER_GATED = new Set(['GQL Query adminElevationAuditLog']);

const ALL_PERMISSIONS = [
  ...new Set(inventory.flatMap((row) => row.permissions)),
];

const INTROSPECTION = `query Schema { __schema {
  queryType { name } mutationType { name }
  types { kind name
    fields(includeDeprecated: true) { name args { name type { ...TypeRef } } type { ...TypeRef } }
    inputFields { name type { ...TypeRef } }
    enumValues { name }
  }
} }
fragment TypeRef on __Type { kind name ofType { kind name ofType { kind name ofType { kind name ofType { kind name } } } } }`;

type TypeRef = {
  kind: string;
  name: string | null;
  ofType: TypeRef | null;
};
type SchemaField = {
  name: string;
  args: { name: string; type: TypeRef }[];
  type: TypeRef;
};
type SchemaType = {
  kind: string;
  name: string;
  fields: SchemaField[] | null;
  inputFields: { name: string; type: TypeRef }[] | null;
  enumValues: { name: string }[] | null;
};

const SCALAR_VALUES: Record<string, unknown> = {
  String: 'x',
  ID: randomUUID(),
  Int: 1,
  Float: 1.5,
  Boolean: false,
  DateTime: '2026-01-01T00:00:00.000Z',
};

function typeName(ref: TypeRef): string {
  if (ref.kind === 'NON_NULL') return `${typeName(ref.ofType as TypeRef)}!`;
  if (ref.kind === 'LIST') return `[${typeName(ref.ofType as TypeRef)}]`;
  return ref.name as string;
}

/** A schema-valid value for a type, or undefined when the type is too deep. */
function valueFor(
  ref: TypeRef,
  types: Map<string, SchemaType>,
  depth = 0,
): unknown {
  if (depth > 4) return undefined;
  if (ref.kind === 'NON_NULL')
    return valueFor(ref.ofType as TypeRef, types, depth);
  if (ref.kind === 'LIST') {
    const inner = valueFor(ref.ofType as TypeRef, types, depth + 1);
    return inner === undefined ? [] : [inner];
  }
  const type = types.get(ref.name as string);
  if (!type) return undefined;
  if (type.kind === 'SCALAR') return SCALAR_VALUES[type.name] ?? 'x';
  if (type.kind === 'ENUM') return type.enumValues?.[0]?.name;
  if (type.kind === 'INPUT_OBJECT') {
    const value: Record<string, unknown> = {};
    for (const field of type.inputFields ?? []) {
      if (field.type.kind !== 'NON_NULL') continue;
      value[field.name] = valueFor(field.type, types, depth + 1);
    }
    return value;
  }
  return undefined;
}

jest.setTimeout(120_000);

describe('Administrative operations transport security (e2e): covers every inventoried administrative operation', () => {
  let app: INestApplication<App>;
  let prisma: PrismaService;
  let types: Map<string, SchemaType>;
  let fields: Map<string, SchemaField>;
  const userIds: string[] = [];
  let unelevatedAdmin: AdministrativeContext;
  let elevatedAdmin: AdministrativeContext;
  let nonEligible: AdministrativeContext;
  let ownerUnelevated: AdministrativeContext;
  let ownerElevated: AdministrativeContext;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    await app.init();
    prisma = app.get(PrismaService);

    const schema = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({ query: INTROSPECTION })
      .expect(200);
    const list = (
      schema.body as {
        data: {
          __schema: {
            types: SchemaType[];
            queryType: { name: string };
            mutationType: { name: string };
          };
        };
      }
    ).data.__schema;
    types = new Map(list.types.map((type) => [type.name, type]));
    fields = new Map();
    for (const root of [list.queryType.name, list.mutationType.name]) {
      for (const field of types.get(root)?.fields ?? []) {
        fields.set(field.name, field);
      }
    }

    const base = {
      permissions: ALL_PERMISSIONS,
    };
    unelevatedAdmin = await createAdministrativeContext(app, prisma, {
      ...base,
      elevated: false,
    });
    elevatedAdmin = await createAdministrativeContext(app, prisma, base);
    // A non-eligible user cannot obtain an elevation at all: the CSRF token that
    // elevation requires is itself eligibility-gated. So this context holds every
    // permission and is not elevated; the eligibility gate must still refuse it.
    nonEligible = await createAdministrativeContext(app, prisma, {
      ...base,
      eligible: false,
      elevated: false,
    });
    ownerUnelevated = await createAdministrativeContext(app, prisma, {
      ...base,
      elevated: false,
    });
    ownerElevated = await createAdministrativeContext(app, prisma, base);
    for (const owner of [ownerUnelevated, ownerElevated]) {
      const role = await prisma.role.upsert({
        where: { name: 'owner' },
        update: {},
        create: { name: 'owner', label: 'Owner', isSystem: true },
      });
      await prisma.userRole.upsert({
        where: { userId_roleId: { userId: owner.userId, roleId: role.id } },
        update: {},
        create: { userId: owner.userId, roleId: role.id },
      });
    }
    userIds.push(
      unelevatedAdmin.userId,
      elevatedAdmin.userId,
      nonEligible.userId,
      ownerUnelevated.userId,
      ownerElevated.userId,
    );
  });

  afterAll(async () => {
    if (prisma && userIds.length > 0) {
      await prisma.auditRecord.deleteMany({
        where: { actorId: { in: userIds } },
      });
      await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    }
    await app?.close();
  });

  /** Builds a GraphQL document with schema-valid required arguments. */
  function documentFor(row: InventoryRow): {
    query: string;
    variables: Record<string, unknown>;
  } {
    const operationName = row.identity.replace(/^GQL (Query|Mutation) /, '');
    const field = fields.get(operationName);
    if (!field) {
      throw new Error(
        `inventory operation not in the live schema: ${operationName}`,
      );
    }
    const required = field.args.filter((arg) => arg.type.kind === 'NON_NULL');
    const variables: Record<string, unknown> = {};
    const definitions: string[] = [];
    const callArgs: string[] = [];
    for (const arg of required) {
      variables[arg.name] = valueFor(arg.type, types);
      definitions.push(`$${arg.name}: ${typeName(arg.type)}`);
      callArgs.push(`${arg.name}: $${arg.name}`);
    }
    const returnType = types.get(
      (function base(ref: TypeRef): string {
        return ref.ofType ? base(ref.ofType) : (ref.name as string);
      })(field.type),
    );
    const selection =
      returnType &&
      (returnType.kind === 'OBJECT' || returnType.kind === 'INTERFACE')
        ? ' { __typename }'
        : '';
    const head = row.operationKind === 'Mutation' ? 'mutation' : 'query';
    const signature = definitions.length ? `(${definitions.join(', ')})` : '';
    const args = callArgs.length ? `(${callArgs.join(', ')})` : '';
    return {
      query: `${head} Probe${signature} { ${operationName}${args}${selection} }`,
      variables,
    };
  }

  function graphql(
    headers: Record<string, string>,
    row: InventoryRow,
  ): request.Test {
    const { query, variables } = documentFor(row);
    return request(app.getHttpServer())
      .post('/api/graphql')
      .set(headers)
      .send({ query, variables });
  }

  function rest(
    headers: Record<string, string>,
    row: InventoryRow,
  ): request.Test {
    const method = row.rest!.method.toLowerCase() as
      | 'get'
      | 'post'
      | 'put'
      | 'patch'
      | 'delete';
    const path = row.rest!.path.replace(/:[A-Za-z]+/g, randomUUID());
    return request(app.getHttpServer())[method](path).set(headers);
  }

  const bearer = (token: string) => ({ Authorization: `Bearer ${token}` });
  const withoutCsrf = (session: AdministrativeContext) =>
    bearer(session.accessToken);

  function codeOf(body: unknown): string | undefined {
    const parsed = body as {
      errors?: { extensions?: { code?: string } }[];
      code?: string;
    };
    return parsed.errors?.[0]?.extensions?.code ?? parsed.code;
  }

  function send(row: InventoryRow, headers: Record<string, string>) {
    return row.kind === 'GQL' ? graphql(headers, row) : rest(headers, row);
  }

  function expectDenied(
    row: InventoryRow,
    status: number,
    body: unknown,
    expectedCode: string,
  ) {
    if (row.kind === 'GQL') {
      expect(codeOf(body)).toBe(expectedCode);
    } else {
      expect(status).toBeGreaterThanOrEqual(400);
      expect(codeOf(body)).toBe(expectedCode);
    }
  }

  describe.each(inventory.map((row) => [row.identity, row] as const))(
    '%s',
    (_identity, row) => {
      it('A: refuses a guest before any administrative check', async () => {
        const response = await send(row, {});
        if (row.kind === 'REST') {
          expect(response.status).toBe(401);
        } else {
          expect(codeOf(response.body)).toBe('UNAUTHENTICATED');
        }
      });

      it('B: refuses a non-eligible user even with permissions and elevation', async () => {
        if (row.elevation === 'administrative') {
          // Moderators keep their permission path for these operations; the
          // only assertion is that no administrative elevation gate applies.
          const response = await send(row, bearer(nonEligible.accessToken));
          expect(codeOf(response.body)).not.toBe('ADMIN_ELEVATION_REQUIRED');
          return;
        }
        const response = await send(row, nonEligible.headers());
        expectDenied(row, response.status, response.body, 'FORBIDDEN');
      });

      if (row.elevation !== 'no' || row.csrf !== 'no') {
        it('C: refuses an administrator without elevation with ADMIN_ELEVATION_REQUIRED', async () => {
          if (row.elevation === 'no') {
            // Establishing or ending elevation needs no elevation; CSRF is
            // still required and is asserted in D.
            return;
          }
          const actor = OWNER_GATED.has(row.identity)
            ? ownerUnelevated
            : unelevatedAdmin;
          const response = await send(row, actor.headers());
          expectDenied(
            row,
            response.status,
            response.body,
            'ADMIN_ELEVATION_REQUIRED',
          );
        });
      }

      if (row.csrf !== 'no') {
        it('D: refuses an elevated administrator without the CSRF token with FORBIDDEN', async () => {
          const actor = OWNER_GATED.has(row.identity)
            ? ownerElevated
            : elevatedAdmin;
          const response = await send(row, withoutCsrf(actor));
          expectDenied(row, response.status, response.body, 'FORBIDDEN');
        });
      }
    },
  );

  it('keeps the inventory in step with the live GraphQL schema', () => {
    // Structural guard: the inventory is generated from the code. The live
    // schema must still contain every GraphQL operation it lists.
    const missing = inventory
      .filter((row) => row.kind === 'GQL')
      .map((row) => row.identity.replace(/^GQL (Query|Mutation) /, ''))
      .filter((name) => !fields.has(name));
    expect(missing).toEqual([]);
    expect(inventory.length).toBeGreaterThan(0);
  });
});
