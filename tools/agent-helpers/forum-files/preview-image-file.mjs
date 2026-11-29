// Local preview only (dss_preview): attaches a photo with EXIF through the real
// API and media worker, then replies to the demo topic.
// Usage from the repository root: node tools/agent-helpers/forum-files/preview-image-file.mjs
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const sharp = createRequire(resolve("apps/worker/package.json"))("sharp");
const api = "http://127.0.0.1:3101/api";
const topicId = "fe4fcc5d-79f4-4a23-b433-766b2804c07c";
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

const { login } = await gql(
  "mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }",
  { input: { email: "admin@dss.local", password } },
);
const token = login.tokens.accessToken;
const authorization = { authorization: `Bearer ${token}` };

const bytes = await sharp({
  create: {
    width: 1600,
    height: 1000,
    channels: 3,
    background: { r: 76, g: 53, b: 160 },
  },
})
  .withExif({ IFD0: { Copyright: "dss-demo-metadata" } })
  .jpeg()
  .toBuffer();
const filename = "demo-photo.jpg";
const { initiateMediaUpload } = await gql(
  "mutation($input: InitiateMediaUploadInput!) { initiateMediaUpload(input: $input) { id } }",
  {
    input: {
      policyKey: "attachment",
      originalFilename: filename,
      declaredMimeType: "image/jpeg",
      declaredSize: bytes.length,
    },
  },
  token,
);
const form = new FormData();
form.set("file", new Blob([bytes], { type: "image/jpeg" }), filename);
const put = await fetch(
  `${api}/media/uploads/${initiateMediaUpload.id}/content`,
  { method: "PUT", headers: authorization, body: form },
);
if (!put.ok) throw new Error(`upload ${put.status}`);

let media;
for (let attempt = 0; attempt < 60 && !media; attempt++) {
  await new Promise((done) => setTimeout(done, 1000));
  const data = await gql(
    'query { editorMedia(input: { first: 5, search: "demo-photo" }) { items { id } } }',
    {},
    token,
  ).catch((error) => {
    throw error;
  });
  media = data.editorMedia.items[0];
}
if (!media) throw new Error("not READY");

const documentJson = JSON.stringify({
  schemaVersion: 1,
  profile: "FORUM_REPLY",
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: "[demo] Фото, додане як файл." }],
      },
      { type: "attachment", attrs: { mediaId: media.id, label: filename } },
    ],
  },
});
await gql(
  "mutation($input: CreateForumReplyInput!) { createForumReply(input: $input) { id } }",
  { input: { topicId, documentJson } },
  token,
);
const expected = createHash("sha256").update(bytes).digest("hex");
console.log("author sha256", expected);

const read = async (headers) => {
  const response = await fetch(
    `http://localhost:3110/community/forum/topics/${topicId}`,
    { headers },
  );
  return response.text();
};
console.log("guest page has hash:", (await read({})).includes(expected));
const owner = await read({ cookie: `dss_access_token=${token}` });
const links = [...owner.matchAll(/\/api\/media\/signed\/[\w.-]+/g)].map(
  (match) => match[0],
);
for (const link of new Set(links)) {
  const response = await fetch(`http://127.0.0.1:3101${link}`);
  const body = Buffer.from(await response.arrayBuffer());
  const same = createHash("sha256").update(body).digest("hex") === expected;
  if (same || response.headers.get("content-type") === "image/webp")
    console.log(
      response.headers.get("content-type"),
      "identical:",
      same,
      "has metadata:",
      body.includes("dss-demo-metadata"),
      response.headers.get("content-disposition") ?? "",
    );
}
