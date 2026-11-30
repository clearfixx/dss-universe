// Local preview only (dss_preview): sends one small ZIP with a Cyrillic name
// straight to the API and prints each step. Run from the repository root.
import { readFileSync } from "node:fs";

const api = "http://127.0.0.1:3101/api";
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
  return response.json();
}

const login = await gql(
  "mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }",
  { input: { email: "admin@dss.local", password } },
);
const token = login.data.login.tokens.accessToken;
const bytes = Buffer.from([0x50, 0x4b, 5, 6, ...new Array(18).fill(0)]);
const name = "Мій проєкт.zip";
const initiated = await gql(
  "mutation($input: InitiateMediaUploadInput!) { initiateMediaUpload(input: $input) { id originalFilename } }",
  {
    input: {
      policyKey: "attachment",
      originalFilename: name,
      declaredMimeType: "application/zip",
      declaredSize: bytes.length,
    },
  },
  token,
);
console.log(JSON.stringify(initiated).slice(0, 600));
const session = initiated.data?.initiateMediaUpload;
if (session) {
  const form = new FormData();
  form.set("file", new Blob([bytes], { type: "application/zip" }), name);
  const response = await fetch(`${api}/media/uploads/${session.id}/content`, {
    method: "PUT",
    headers: { authorization: `Bearer ${token}` },
    body: form,
  });
  console.log(response.status, (await response.text()).slice(0, 600));
}
