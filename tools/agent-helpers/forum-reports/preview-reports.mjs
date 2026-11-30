// Local preview only (dss_preview): a throwaway member replies in the demo
// topic and reports an admin post. Run from the repository root.
import { randomUUID } from "node:crypto";

const api = "http://127.0.0.1:3101/api/graphql";
const topicId = "fe4fcc5d-79f4-4a23-b433-766b2804c07c";

async function gql(query, variables, token) {
  const response = await fetch(api, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query, variables }),
  });
  const body = await response.json();
  if (body.errors) throw new Error(JSON.stringify(body.errors).slice(0, 400));
  return body.data;
}

const name = `demo-reporter-${Date.now().toString(36)}`;
const { register } = await gql(
  "mutation($input: RegisterInput!) { register(input: $input) { tokens { accessToken } } }",
  {
    input: {
      email: `${name}@dss.test`,
      username: name,
      displayName: "Demo Reporter",
      password: randomUUID(),
    },
  },
);
const token = register.tokens.accessToken;

const { forumPosts } = await gql(
  "query($topicId: ID!) { forumPosts(topicId: $topicId, limit: 20) { items { id number author { username } } } }",
  { topicId },
  token,
);
const target = forumPosts.items.find((post) => post.number === 1);
await gql(
  'mutation($postId: ID!) { reportForumPost(postId: $postId, category: SPAM, comment: "[demo] перевірка черги") }',
  { postId: target.id },
  token,
);
console.log("reported post #1");

const documentJson = JSON.stringify({
  schemaVersion: 1,
  profile: "FORUM_REPLY",
  content: {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "[demo] Допис, на який можна поскаржитися." },
        ],
      },
    ],
  },
});
await gql(
  "mutation($input: CreateForumReplyInput!) { createForumReply(input: $input) { number } }",
  { input: { topicId, documentJson } },
  token,
)
  .then(({ createForumReply }) =>
    console.log("replied as #" + createForumReply.number),
  )
  .catch((error) => console.log("reply refused:", error.message));
