/*
 * LOC-03 E2E data helper (local, disposable test database only).
 *
 * Guard: refuses to run unless the database is dss_loc_test on 127.0.0.1:5635.
 * Reads the connection string from LOC03_E2E_DATABASE_URL (never committed).
 *
 * Usage:
 *   node seed-e2e.cjs seed                    # keys, uk + en translations, en inactive
 *   node seed-e2e.cjs en-active true|false    # deactivate / activate English (test DB only)
 *   node seed-e2e.cjs set-en-role "<text>"    # change a published English value (no rebuild needed)
 *   node seed-e2e.cjs seed-user               # test user (password from LOC03_E2E_USER_PASSWORD)
 *
 * English activation is a direct SQL write because the API correctly blocks it.
 * It exists only to exercise the runtime against a disposable database.
 */
const path = require("node:path");
const { createHash } = require("node:crypto");

const { Client } = require(path.join(__dirname, "../../../apps/api/node_modules/pg"));

const url = process.env.LOC03_E2E_DATABASE_URL;
if (!url) throw new Error("LOC03_E2E_DATABASE_URL is not set");
const parsed = new URL(url);
if (
  parsed.hostname !== "127.0.0.1" ||
  parsed.port !== "5635" ||
  parsed.pathname.replace("/", "") !== "dss_loc_test"
) {
  throw new Error("refusing to run: only dss_loc_test on 127.0.0.1:5635 is allowed");
}

const sha = (text) => createHash("sha256").update(text, "utf8").digest("hex");

const KEYS = {
  "news.count":
    "Новин: {count, plural, one {# матеріал} few {# матеріали} many {# матеріалів} other {# матеріалу}}",
  "news.role": "Роль: {role, select, admin {Адміністратор} other {Користувач}}",
  "news.total": "Всього {total, number}",
};
const UK = { "news.count": KEYS["news.count"] };
const EN = {
  "news.role": "Role: {role, select, admin {Administrator} other {User}}",
  "news.total": "Total {total, number}",
};

async function main() {
  const [command, arg] = process.argv.slice(2);
  const client = new Client({ connectionString: url });
  await client.connect();
  try {
    const lang = async (code) =>
      (await client.query('select id from localization_languages where "normalizedCode" = $1', [code])).rows[0];

    if (command === "seed") {
      await client.query(
        `insert into localization_languages (id, code, "normalizedCode", name, "isActive", "isPrimary", "updatedAt")
         values (gen_random_uuid(), 'en', 'en', 'English', false, false, now())
         on conflict ("normalizedCode") do nothing`,
      );
      for (const [key, source] of Object.entries(KEYS)) {
        await client.query(
          `insert into localization_keys (id, key, namespace, origin, "sourceUk", "sourceHash", "sourceVersion", "updatedAt")
           values (gen_random_uuid(), $1, 'news', 'CUSTOM', $2, $3, 1, now())
           on conflict (key) do nothing`,
          [key, source, sha(source)],
        );
      }
      const uk = await lang("uk");
      const en = await lang("en");
      for (const [key, value] of Object.entries(UK)) {
        await upsertTranslation(client, key, uk.id, value);
      }
      for (const [key, value] of Object.entries(EN)) {
        await upsertTranslation(client, key, en.id, value);
      }
      await bumpVersion(client);
      console.log("seeded: keys", Object.keys(KEYS).length, "uk", Object.keys(UK).length, "en", Object.keys(EN).length);
      return;
    }

    if (command === "en-active") {
      const active = arg === "true";
      const en = await lang("en");
      await client.query('update localization_languages set "isActive" = $1, "updatedAt" = now() where id = $2', [active, en.id]);
      await bumpVersion(client);
      console.log("en active =", active);
      return;
    }

    if (command === "set-en-role") {
      const en = await lang("en");
      await upsertTranslation(client, "news.role", en.id, arg);
      await bumpVersion(client);
      console.log("en news.role updated");
      return;
    }

    if (command === "seed-user") {
      // Test user for the authenticated browser scenario. Password comes from the
      // environment (LOC03_E2E_USER_PASSWORD) and is never written to the repository.
      const password = process.env.LOC03_E2E_USER_PASSWORD;
      if (!password || password.length < 12) throw new Error("LOC03_E2E_USER_PASSWORD (12+ chars) is required");
      const bcrypt = require(path.join(__dirname, "../../../apps/api/node_modules/bcrypt"));
      const hash = await bcrypt.hash(password, 10);
      await client.query(
        `insert into users (id, email, username, "passwordHash", "displayName", "emailVerifiedAt", "createdAt", "updatedAt")
         values (gen_random_uuid(), 'loc03.e2e@test.invalid', 'loc03e2e', $1, 'LOC-03 E2E', now(), now(), now())
         on conflict (email) do update set "passwordHash" = excluded."passwordHash"`,
        [hash],
      );
      console.log("seeded test user");
      return;
    }

    throw new Error(`unknown command: ${command}`);
  } finally {
    await client.end();
  }
}

async function upsertTranslation(client, key, languageId, value) {
  const row = (await client.query("select id, \"sourceHash\", \"sourceVersion\" from localization_keys where key = $1", [key])).rows[0];
  await client.query(
    `insert into localization_translations (id, "keyId", "languageId", value, "sourceHash", "sourceVersion", "updatedAt")
     values (gen_random_uuid(), $1, $2, $3, $4, $5, now())
     on conflict ("keyId", "languageId") do update set value = excluded.value, "updatedAt" = now()`,
    [row.id, languageId, value, row.sourceHash, row.sourceVersion],
  );
}

async function bumpVersion(client) {
  await client.query(
    `insert into localization_catalog_state (id, version, "updatedAt") values (1, 1, now())
     on conflict (id) do update set version = localization_catalog_state.version + 1, "updatedAt" = now()`,
  );
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
