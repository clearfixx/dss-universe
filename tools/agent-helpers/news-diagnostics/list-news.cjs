// Diagnostic: lists recent News articles (read-only). Reads DATABASE_URL from apps/api/.env.
const fs = require('fs');
const path = require('path');
const { Client } = require(require.resolve('pg', { paths: [path.join(__dirname, '../../../apps/api')] }));

const envFile = path.join(__dirname, '../../../apps/api/.env');
const match = fs.readFileSync(envFile, 'utf8').match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = match[1].replace(/\?schema=.*$/, '');

(async () => {
  const client = new Client({ connectionString: url });
  await client.connect();
  const { rows } = await client.query(
    `select id, title, status, "authorId", "coverMediaId" is not null as has_cover,
            "submittedAt", "approvedAt", "publishedAt"
       from news_articles order by "createdAt" desc limit 10`,
  );
  console.table(rows);
  await client.end();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
