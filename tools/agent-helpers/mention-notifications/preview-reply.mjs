// Posts one reply that mentions the seeded admin, as the seeded user, against
// the local preview API only. Credentials come from the development seed.
import { readFileSync } from "node:fs";

const API = "http://localhost:3101/api/graphql";
const seed = readFileSync("apps/api/prisma/seed/users.seed.ts", "utf8");
const email = /USER_EMAIL\s*=\s*['"]([^'"]+)['"]/.exec(seed)?.[1];
const password = /bcrypt\.hash\(['"]([^'"]+)['"]/.exec(seed)?.[1];
const [topicId, adminId] = process.argv.slice(2);

async function gql(query, variables, token) {
  const response = await fetch(API, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (body.errors) throw new Error(body.errors.map((e) => e.message).join("; "));
  return body.data;
}

const { login } = await gql(
  "mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }",
  { input: { email, password } },
);
const document = {
  schemaVersion: 1,
  profile: "FORUM_REPLY",
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          {
            type: "mention",
            attrs: { userId: adminId, username: "admin" },
            marks: [{ type: "bold" }],
          },
          { type: "text", text: " перевірка сповіщення про згадку." },
        ],
      },
    ],
  },
};
const reply = await gql(
  "mutation($input: CreateForumReplyInput!) { createForumReply(input: $input) { number } }",
  { input: { topicId, documentJson: JSON.stringify(document) } },
  login.tokens.accessToken,
);
console.log("reply #" + reply.createForumReply.number);
