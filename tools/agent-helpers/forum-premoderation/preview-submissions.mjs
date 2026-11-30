// Local preview only (dss_preview): a throwaway member sends two replies to a
// premoderated forum. Run from the repository root.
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
  return response.json();
}

const name = `demo-newbie-${Date.now().toString(36)}`;
const registered = await gql(
  "mutation($input: RegisterInput!) { register(input: $input) { tokens { accessToken } } }",
  {
    input: {
      email: `${name}@dss.test`,
      username: name,
      displayName: "Demo Newbie",
      password: randomUUID(),
    },
  },
);
const token = registered.data.register.tokens.accessToken;

for (const text of [
  "[demo] Відповідь, яку варто схвалити.",
  "[demo] Відповідь, яку варто відхилити.",
]) {
  const input = {
    topicId,
    documentJson: JSON.stringify({
      schemaVersion: 1,
      profile: "FORUM_REPLY",
      content: {
        type: "doc",
        content: [{ type: "paragraph", content: [{ type: "text", text }] }],
      },
    }),
  };
  const direct = await gql(
    "mutation($input: CreateForumReplyInput!) { createForumReply(input: $input) { number } }",
    { input },
    token,
  );
  console.log("direct:", direct.errors?.[0]?.message ?? "PUBLISHED");
  const queued = await gql(
    "mutation($input: CreateForumReplyInput!) { submitForumReply(input: $input) }",
    { input },
    token,
  );
  console.log("queued:", queued.errors?.[0]?.message ?? "ok");
}
