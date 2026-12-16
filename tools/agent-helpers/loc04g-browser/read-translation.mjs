// Read-only check of the stored German test translation on the isolated dss_test DB.
import { createRequire } from 'node:module';
const require = createRequire('F:/Code/dss-loc-asb/apps/api/package.json');
const { Client } = require('pg');
const url = process.env.DATABASE_URL ?? '';
if (!/\/dss_test(\?|$)/.test(url)) throw new Error('dss_test only');
const c = new Client({ connectionString: url });
await c.connect();
try {
  const q = await c.query(`select t.value, t.revision, l.code from localization_translations t join localization_keys k on k.id = t."keyId" join localization_languages l on l.id = t."languageId" where k.key = $1 and l.code = $2`, ['g6.browser.title', 'de']);
  console.log(JSON.stringify(q.rows));
} finally {
  await c.end();
}
