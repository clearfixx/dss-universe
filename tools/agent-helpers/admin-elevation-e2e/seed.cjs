/*
 * LOC-04E browser E2E data helper (disposable test database only).
 *
 * Guard: refuses to run unless the database is dss_test on 127.0.0.1:5434 (dss-loc-asb-test).
 * Reads the connection string from ADMIN_ELEVATION_E2E_DATABASE_URL (never committed).
 * The test password comes from ADMIN_ELEVATION_E2E_USER_PASSWORD and is never printed.
 *
 * Commands:
 *   seed              E2E admin user: admin role link and direct admin.command-deck.access
 *   grant-admin       re-link the admin role (restores access after a revoke)
 *   revoke-admin      remove the admin role link (permission revoked scenario)
 *   reset-elevations  delete the E2E user's elevation rows (fresh state per test)
 *   expire-idle       move idle and last-activity into the past (controlled expiry)
 *   expire-absolute   move the absolute deadline into the past (controlled expiry)
 */
const path = require("node:path");

const apiNodeModules = path.join(__dirname, "../../../apps/api/node_modules");
const { Client } = require(path.join(apiNodeModules, "pg"));
const bcrypt = require(path.join(apiNodeModules, "bcrypt"));

const url = process.env.ADMIN_ELEVATION_E2E_DATABASE_URL;
if (!url) throw new Error("ADMIN_ELEVATION_E2E_DATABASE_URL is not set");
const parsed = new URL(url);
if (parsed.hostname !== "127.0.0.1" || parsed.port !== "5434" || parsed.pathname.replace("/", "") !== "dss_test") {
  throw new Error("refusing to run: only dss_test on 127.0.0.1:5434 (dss-loc-asb-test) is allowed");
}

const EMAIL = "asb.e2e@test.invalid";
const PERMISSION_KEY = "admin.command-deck.access";

async function main() {
  const [command] = process.argv.slice(2);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    if (command === "seed") {
      const password = process.env.ADMIN_ELEVATION_E2E_USER_PASSWORD;
      if (!password || password.length < 12) throw new Error("ADMIN_ELEVATION_E2E_USER_PASSWORD (12+ chars) is required");
      const hash = await bcrypt.hash(password, 10);
      const role = await client.query(
        `insert into roles (id, name, label, "isSystem", "updatedAt")
         values (gen_random_uuid(), 'admin', 'Administrator', true, now())
         on conflict (name) do update set label = excluded.label
         returning id`,
      );
      const permission = await client.query(
        `insert into permissions (id, key, label, "updatedAt")
         values (gen_random_uuid(), $1, 'Access administrative Command Deck', now())
         on conflict (key) do update set label = excluded.label
         returning id`,
        [PERMISSION_KEY],
      );
      // The shared admin role must not gain the permission: other suites rely on
      // it. Remove any link left by earlier runs, then grant the permission to the
      // E2E user only.
      await client.query(
        `delete from role_permissions where "roleId" = $1 and "permissionId" = $2`,
        [role.rows[0].id, permission.rows[0].id],
      );
      const user = await client.query(
        `insert into users (id, email, username, "passwordHash", "displayName", "emailVerifiedAt", "createdAt", "updatedAt")
         values (gen_random_uuid(), $1, 'asbe2e', $2, 'LOC-04E E2E', now(), now(), now())
         on conflict (email) do update set "passwordHash" = excluded."passwordHash", status = 'ACTIVE'
         returning id`,
        [EMAIL, hash],
      );
      await client.query(
        `insert into user_roles ("userId", "roleId") values ($1, $2) on conflict do nothing`,
        [user.rows[0].id, role.rows[0].id],
      );
      await client.query(
        `insert into user_permissions ("userId", "permissionId") values ($1, $2) on conflict do nothing`,
        [user.rows[0].id, permission.rows[0].id],
      );
      console.log("seeded admin e2e user");
      return;
    }

    const userId = (await client.query("select id from users where email = $1", [EMAIL])).rows[0]?.id;
    if (!userId) throw new Error("seed has not been run");

    if (command === "grant-admin") {
      await client.query(
        `insert into user_roles ("userId", "roleId") select $1, id from roles where name = 'admin' on conflict do nothing`,
        [userId],
      );
      console.log("granted");
      return;
    }
    if (command === "revoke-admin") {
      await client.query(
        `delete from user_roles where "userId" = $1 and "roleId" in (select id from roles where name = 'admin')`,
        [userId],
      );
      console.log("revoked");
      return;
    }
    if (command === "reset-elevations") {
      await client.query(`delete from "AdminElevation" where "userId" = $1`, [userId]);
      console.log("reset");
      return;
    }
    if (command === "expire-idle") {
      await client.query(
        `update "AdminElevation" set "elevatedAt" = now() - interval '3 minutes',
           "lastActivityAt" = now() - interval '2 minutes',
           "idleExpiresAt" = now() - interval '1 minute'
         where "userId" = $1 and "endedAt" is null`,
        [userId],
      );
      console.log("idle expired");
      return;
    }
    if (command === "expire-absolute") {
      await client.query(
        `update "AdminElevation" set "elevatedAt" = now() - interval '3 minutes',
           "lastActivityAt" = now() - interval '2 minutes',
           "idleExpiresAt" = now() - interval '1 minute',
           "absoluteExpiresAt" = now() - interval '1 minute'
         where "userId" = $1 and "endedAt" is null`,
        [userId],
      );
      console.log("absolute expired");
      return;
    }
    throw new Error(`unknown command: ${command}`);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
