// Local preview only (dss_preview, API on 3101): direct GraphQL checks of the
// review fixes. Run from the repository root after the forum-owner-notes seed.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";

const api = "http://127.0.0.1:3101/api/graphql";
const password = /bcrypt\.hash\('([^']+)'/.exec(readFileSync("apps/api/prisma/seed/users.seed.ts", "utf8"))[1];
const sql = (s) => execFileSync("docker", ["exec", "dss-claude-postgres-test", "psql", "-U", "dss_test", "-d", "dss_preview", "-At", "-c", s], { encoding: "utf8" }).trim();
const gql = async (query, variables, token) =>
  (await fetch(api, { method: "POST", headers: { "content-type": "application/json", ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify({ query, variables }) })).json();
const signIn = async (email) =>
  (await gql("mutation($input: LoginInput!) { login(input: $input) { tokens { accessToken } } }", { input: { email, password } })).data.login.tokens.accessToken;
const show = (label, r) => console.log(label, r.errors ? "ERR " + r.errors[0].message : "OK " + JSON.stringify(r.data).slice(0, 220));

const tokens = {};
for (const n of ["author", "reader1", "reader3", "curator"]) tokens[n] = await signIn(`${n}@dss.test`);
tokens.admin = await signIn("admin@dss.local");
const [topicId, readme] = sql(`select t.id, m.id from forum_topics t, media m where t.title like '[demo]%' and m."originalFilename"='README.md' order by t."createdAt" desc limit 1`).split("|");
sql(`update media set visibility='PUBLIC' where id='${readme}'`);
sql("delete from forum_posting_cooldowns");
const doc = JSON.stringify({ schemaVersion: 1, profile: "FORUM_REPLY", content: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "[demo] Чужий файл у моєму дописі." }] }, { type: "attachment", attrs: { mediaId: readme, label: "README.md" } }] } });
const reply = await gql("mutation($input: CreateForumReplyInput!) { createForumReply(input: $input) { id } }", { input: { topicId, documentJson: doc } }, tokens.reader1);
show("reply with another member's file", reply);
const postId = reply.data.createForumReply.id;
const view = "query($t: ID!) { forumPosts(topicId: $t, limit: 50) { items { id attachments { ownedByViewer canSeeDownloaders downloadCount } } } }";
for (const n of ["author", "reader1"]) {
  const r = await gql(view, { t: topicId }, tokens[n]);
  console.log(n, "sees", JSON.stringify(r.errors ?? r.data.forumPosts.items.find((p) => p.id === postId).attachments));
}
const take = "mutation($p: ID!, $m: ID!) { downloadForumFile(postId: $p, mediaId: $m) }";
const list = "query($p: ID!, $m: ID!) { forumFileDownloaders(postId: $p, mediaId: $m) { total } }";
for (const n of ["reader3", "author"]) show(`${n} downloads`, await gql(take, { p: postId, m: readme }, tokens[n]));
for (const n of ["reader1", "author", "admin"]) show(`${n} lists downloaders`, await gql(list, { p: postId, m: readme }, tokens[n]));
console.log("count", JSON.stringify((await gql(view, { t: topicId }, tokens.reader3)).data.forumPosts.items.find((p) => p.id === postId).attachments));
sql(`update media_references set "removedAt"=now() where "targetId"='${postId}'`);
for (const n of ["author", "admin"]) show(`${n} lists after removal`, await gql(list, { p: postId, m: readme }, tokens[n]));
show("outsider changes type", await gql("mutation($t: ID!) { setForumTopicKind(topicId: $t, kind: QUESTION) { kind } }", { t: topicId }, tokens.reader3));
show("outsider adds poll", await gql(`mutation($t: ID!) { attachForumTopicPoll(topicId: $t, input: { question: "Чи так?", options: ["Так", "Ні"], visibility: "OPEN", maxChoices: 1 }) { pollId } }`, { t: topicId }, tokens.reader3));

// A topic with an accepted answer: the editor's type change fails there.
sql(`update forum_topics set kind='QUESTION', state='OPEN' where id='${topicId}'`);
const answer = sql(`select id from forum_posts where "topicId"='${topicId}' and state='VISIBLE' and number>1 and "authorId"<>(select "authorId" from forum_topics where id='${topicId}') order by number desc limit 1`);
show("accept answer", await gql("mutation($t: ID!, $p: ID!) { acceptForumAnswer(topicId: $t, postId: $p) { acceptedAnswerPostId } }", { t: topicId, p: answer }, tokens.admin));
console.log("topic", topicId, "revision", sql(`select revision from forum_posts where "topicId"='${topicId}' and number=1`));
