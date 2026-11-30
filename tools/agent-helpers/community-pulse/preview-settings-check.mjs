// Local preview only (dss_preview): runs the settings query as the seeded
// admin and prints its errors. Run from the repository root.
import { readFileSync } from "node:fs";

const api = "http://127.0.0.1:3101/api/graphql";
const seed = readFileSync("apps/api/prisma/seed/users.seed.ts", "utf8");
const password = /bcrypt\.hash\('([^']+)'/.exec(seed)[1];
const operations = readFileSync(
  "apps/web/src/graphql/operations/profile.graphql",
  "utf8",
);

async function gql(query, variables, token) {
  const response = await fetch(api, {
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
const query = operations
  .split(/\n(?=query |mutation |fragment )/)
  .find((block) => block.startsWith("query ProfileSettings"));
const result = await gql(query, {}, token);
console.log(JSON.stringify(result.errors ?? "no errors").slice(0, 900));
for (const probe of ["{ viewer { socialLinks { platform } } }", "{ viewer { id followerCount isOnline } }"]) {
  console.log(probe, JSON.stringify(await gql(probe, {}, token)).slice(0, 300));
}
console.log(query.slice(0, 700));
