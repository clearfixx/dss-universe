// Local preview only (dss_preview): uploads two demo files, stands in for the
// media worker on them and posts a topic that attaches both.
// Usage from the repository root: node tools/agent-helpers/forum-files/preview-files.mjs
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const api = "http://127.0.0.1:3101/api";
const forumId = "ef1ce2c8-00e6-4a2d-bebd-09b1aa330d34";
const seed = readFileSync("apps/api/prisma/seed/users.seed.ts", "utf8");
const password = /bcrypt\.hash\('([^']+)'/.exec(seed)[1];

async function gql(query, variables, token) {
  const response = await fetch(`${api}/graphql`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors));
  return body.data;
}

const sql = (statement) =>
  execFileSync(
    "docker",
    ["exec", "dss-claude-postgres-test", "psql", "-U", "dss_test", "-d", "dss_preview", "-At", "-c", statement],
    { encoding: "utf8" },
  ).trim();

const { login } = await gql(
  "mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }",
  { input: { email: "admin@dss.local", password } },
);
const token = login.tokens.accessToken;

async function upload(filename, mimeType, bytes) {
  const { initiateMediaUpload } = await gql(
    "mutation($input: InitiateMediaUploadInput!) { initiateMediaUpload(input: $input) { id } }",
    {
      input: {
        policyKey: "attachment",
        originalFilename: filename,
        declaredMimeType: mimeType,
        declaredSize: bytes.length,
      },
    },
    token,
  );
  const form = new FormData();
  form.set("file", new Blob([bytes], { type: mimeType }), filename);
  const response = await fetch(
    `${api}/media/uploads/${initiateMediaUpload.id}/content`,
    { method: "PUT", headers: { authorization: `Bearer ${token}` }, body: form },
  );
  if (!response.ok) throw new Error(`upload ${response.status}`);
  const row = sql(
    `select id, "storageKey", metadata->>'temporaryKey' from media where "originalFilename"='${filename}' order by "createdAt" desc limit 1`,
  );
  const [id, storageKey, temporaryKey] = row.split("|");
  const root = "apps/api/uploads";
  mkdirSync(dirname(join(root, storageKey)), { recursive: true });
  copyFileSync(join(root, temporaryKey), join(root, storageKey));
  sql(`update media set status='READY', "readyAt"=now() where id='${id}'`);
  return id;
}

const readme = await upload(
  "README.md",
  "text/markdown",
  Buffer.from("# Demo\n\nПеревірка вкладених файлів.\n".repeat(40)),
);
// An empty ZIP archive: just the end-of-central-directory record.
const zip = await upload(
  "demo-project.zip",
  "application/zip",
  Buffer.from([0x50, 0x4b, 5, 6, ...new Array(18).fill(0)]),
);

const documentJson = JSON.stringify({
  schemaVersion: 1,
  profile: "FORUM_TOPIC",
  content: {
    type: "doc",
    content: [
      { type: "paragraph", content: [{ type: "text", text: "[demo] Допис із двома файлами." }] },
      { type: "attachment", attrs: { mediaId: readme, label: "README.md" } },
      { type: "attachment", attrs: { mediaId: zip, label: "demo-project.zip" } },
    ],
  },
});
sql(`update forums set "allowAttachments"=true where id='${forumId}'`);
const { createForumTopic } = await gql(
  "mutation($input: CreateForumTopicInput!) { createForumTopic(input: $input) { topic { id } } }",
  { input: { forumId, kind: "DISCUSSION", title: "[demo] Вкладені файли", documentJson } },
  token,
);
console.log(createForumTopic.topic.id);
