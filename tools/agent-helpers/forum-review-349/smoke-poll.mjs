// Local preview only: an outsider may not attach a poll by a direct call.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
const api = "http://127.0.0.1:3101/api/graphql";
const password = /bcrypt\.hash\('([^']+)'/.exec(readFileSync("apps/api/prisma/seed/users.seed.ts", "utf8"))[1];
const sql = (s) => execFileSync("docker", ["exec", "dss-claude-postgres-test", "psql", "-U", "dss_test", "-d", "dss_preview", "-At", "-c", s], { encoding: "utf8" }).trim();
const gql = async (query, variables, token) => (await fetch(api, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ query, variables }) })).json();
const token = (await gql("mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }", { input: { email: "reader3@dss.test", password } })).data.login.tokens.accessToken;
const [topicId, curator, author] = sql(`select t.id, coalesce(c.email,'-'), a.email from forum_topics t left join users c on c.id=t."curatorId" join users a on a.id=t."authorId" where t.title like '[demo]%' order by t."createdAt" desc limit 1`).split("|");
const r = await gql(`mutation($t: ID!) { attachForumTopicPoll(topicId: $t, input: { question: "Чи так?", options: ["Так", "Ні"], visibility: "OPEN", maxChoices: 1 }) { pollId } }`, { t: topicId }, token);
console.log("outsider adds poll", r.errors?.[0].message ?? "OK", "| topic", topicId, "curator", curator, "author", author, "poll count", sql("select count(*) from polls"));
