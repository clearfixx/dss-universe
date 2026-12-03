// Diagnostic: lists a media item's status, visibility and variants (read-only).
const fs = require('fs');
const path = require('path');
const { Client } = require(require.resolve('pg', { paths: [path.join(__dirname, '../../../apps/api')] }));

const envFile = path.join(__dirname, '../../../apps/api/.env');
const match = fs.readFileSync(envFile, 'utf8').match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = match[1].replace(/\?schema=.*$/, '');
const mediaId = process.argv[2];

(async () => {
  const client = new Client({ connectionString: url });
  await client.connect();
  const media = await client.query(
    'select id, status, visibility, kind, "ownerId", "mimeType", "deletedAt" from media where id = $1',
    [mediaId],
  );
  const variants = await client.query(
    'select name, "mimeType", "storageKey" from media_variants where "mediaId" = $1',
    [mediaId],
  ).catch((error) => [{ error: error.message }]);
  console.table(media.rows);
  console.table(variants.rows ?? variants);
  await client.end();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
