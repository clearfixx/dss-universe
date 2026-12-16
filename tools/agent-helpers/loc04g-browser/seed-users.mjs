// LOC-04G browser acceptance: seed test accounts on the ISOLATED test database.
// Usage: node seed-users.mjs   (env: DATABASE_URL, API_URL, TEST_PASSWORD)
// Never points at a production database; refuses anything but the dss_test database.
import { createRequire } from 'node:module';

const require = createRequire('F:/Code/dss-loc-asb/apps/api/package.json');
const { Client } = require('pg');

const databaseUrl = process.env.DATABASE_URL ?? '';
if (!/\/dss_test(\?|$)/.test(databaseUrl)) {
  throw new Error('Refusing to run: DATABASE_URL must point at the dss_test database.');
}
const apiUrl = process.env.API_URL ?? 'http://127.0.0.1:3101/api/graphql';
const password = process.env.TEST_PASSWORD;
if (!password) throw new Error('TEST_PASSWORD is required (test fixture value).');

const ACCOUNTS = [
  {
    username: 'g6owner', email: 'g6owner@dss.test', displayName: 'G6 Owner',
    admin: true,
    permissions: [
      'admin.command-deck.access',
      'localization.languages.manage',
      'localization.keys.manage',
      'localization.history.read',
      'localization.translations.manage',
    ],
  },
  { username: 'g6user', email: 'g6user@dss.test', displayName: 'G6 User', admin: false, permissions: [] },
  {
    username: 'g6noperm', email: 'g6noperm@dss.test', displayName: 'G6 No Perm',
    admin: true, permissions: ['admin.command-deck.access'],
  },
];

async function register(account) {
  const res = await fetch(apiUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'http://localhost:3100' },
    body: JSON.stringify({
      query: 'mutation R($input: RegisterInput!) { register(input: $input) { user { id } } }',
      variables: { input: { username: account.username, email: account.email, password, displayName: account.displayName } },
    }),
  });
  const body = await res.json();
  const exists = (body.errors ?? []).some((e) => /exist|taken|already/i.test(e.message));
  if (body.errors && !exists) throw new Error(`register ${account.username}: ${body.errors[0].message}`);
  return body.data?.register?.user?.id ?? null;
}

const db = new Client({ connectionString: databaseUrl });
await db.connect();
try {
  for (const account of ACCOUNTS) {
    await register(account);
    const { rows } = await db.query('SELECT id FROM users WHERE username = $1', [account.username]);
    if (rows.length === 0) throw new Error(`user ${account.username} not found after register`);
    const userId = rows[0].id;
    if (account.admin) {
      const role = await db.query(
        `INSERT INTO roles (id, name, label, "isSystem", "updatedAt") VALUES (gen_random_uuid(), 'admin', 'Administrator', true, now())
         ON CONFLICT (name) DO UPDATE SET label = roles.label RETURNING id`,
      );
      await db.query(
        `INSERT INTO user_roles ("userId", "roleId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, role.rows[0].id],
      );
    }
    for (const key of account.permissions) {
      const perm = await db.query(
        `INSERT INTO permissions (id, key, label, "updatedAt") VALUES (gen_random_uuid(), $1, $1, now())
         ON CONFLICT (key) DO UPDATE SET label = permissions.label RETURNING id`,
        [key],
      );
      await db.query(
        `INSERT INTO user_permissions ("userId", "permissionId") VALUES ($1, $2) ON CONFLICT DO NOTHING`,
        [userId, perm.rows[0].id],
      );
    }
    console.log(`ok ${account.username} admin=${account.admin} perms=${account.permissions.length}`);
  }
} finally {
  await db.end();
}
