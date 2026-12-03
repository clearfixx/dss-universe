// Diagnostic: lists the attachment media referenced by one News article (read-only).
const fs = require('fs');
const path = require('path');
const { Client } = require(require.resolve('pg', { paths: [path.join(__dirname, '../../../apps/api')] }));

const envFile = path.join(__dirname, '../../../apps/api/.env');
const match = fs.readFileSync(envFile, 'utf8').match(/^DATABASE_URL="?([^"\n]+)"?/m);
const url = match[1].replace(/\?schema=.*$/, '');
const articleId = process.argv[2];

function attachmentIds(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (node.type === 'attachment' && node.attrs?.mediaId) out.push(node.attrs.mediaId);
  (node.content ?? []).forEach((child) => attachmentIds(child, out));
  return out;
}

(async () => {
  const client = new Client({ connectionString: url });
  await client.connect();
  const article = await client.query('select status, document from news_articles where id = $1', [articleId]);
  const ids = attachmentIds(article.rows[0]?.document?.content);
  console.log('status:', article.rows[0]?.status, 'attachments in text:', ids.length);
  if (ids.length) {
    const media = await client.query(
      'select id, status, visibility, kind, "deletedAt" from media where id = any($1::text[])',
      [ids],
    );
    console.table(media.rows);
  }
  await client.end();
})().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
