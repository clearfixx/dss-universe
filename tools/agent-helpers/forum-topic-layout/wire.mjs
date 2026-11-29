import { writeFileSync, mkdirSync } from "node:fs";
import { sub } from "../forum-feedback/sub.mjs";

const dir = "apps/web/src/features/forum";

// ---- 1. the author's own IP and User-Agent ----
writeFileSync(
  `${dir}/forum-client-headers.ts`,
  `/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-client-headers.ts
 *
 * 🎯 Purpose:
 * New posts reach the API from this server, so the author's own User-Agent
 * and address chain are passed on for the staff IP+UA record.
 *
 * ⚠️ Important:
 * The API believes X-Forwarded-For only for the hops named in TRUST_PROXY,
 * and the first entry is only as honest as the proxy in front of this
 * server. Send these headers with post creation only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
const FORWARDED = ["user-agent", "x-forwarded-for"] as const;

export function forumClientHeaders(incoming: {
  get(name: string): string | null;
}): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of FORWARDED) {
    const value = incoming.get(name)?.trim();
    if (value) result[name] = value;
  }
  return result;
}
`,
);
writeFileSync(
  `${dir}/forum-client-headers.spec.ts`,
  `import { describe, expect, it } from "vitest";

import { forumClientHeaders } from "./forum-client-headers";

describe("forumClientHeaders", () => {
  it("passes on the browser's agent and address chain only", () => {
    expect(
      forumClientHeaders(
        new Headers({
          "user-agent": "Mozilla/5.0 Test",
          "x-forwarded-for": "203.0.113.7",
          cookie: "secret=1",
          authorization: "Bearer other",
        }),
      ),
    ).toEqual({
      "user-agent": "Mozilla/5.0 Test",
      "x-forwarded-for": "203.0.113.7",
    });
  });

  it("adds nothing when the request has neither", () => {
    expect(forumClientHeaders(new Headers())).toEqual({});
  });
});
`,
);

const actions = `${dir}/forum-actions.ts`;
sub(actions, `import { cookies } from "next/headers";`, `import { cookies, headers } from "next/headers";`);
sub(actions, `async function optionalSession() {`, `/** A signed-in request that writes a post, with the author's own headers. */
async function signedInAuthor() {
  const session = await signedIn();
  return {
    headers: { ...forumClientHeaders(await headers()), ...session.headers },
  };
}

async function optionalSession() {`);
sub(actions, `  revalidate?: string,
): Promise<ForumResult<R>> {
  return forumResult(async () => {
    const result = await getClient().mutate({
      mutation,
      variables,
      context: await signedIn(),
    });`, `  revalidate?: string,
  session: () => Promise<{ headers: Record<string, string> }> = signedIn,
): Promise<ForumResult<R>> {
  return forumResult(async () => {
    const result = await getClient().mutate({
      mutation,
      variables,
      context: await session(),
    });`);
for (const name of ["createForumTopic", "createForumReply"]) {
  sub(actions, `    (d) => d.${name},
    revalidate,
  );`, `    (d) => d.${name},
    revalidate,
    signedInAuthor,
  );`);
}
sub(actions, `} from "@/gql/graphql";`, `} from "@/gql/graphql";
import { forumClientHeaders } from "./forum-client-headers";`);

sub("apps/api/.env.example", `# Leave empty when the API is reached directly.`, `# Leave empty when the API is reached directly. The web server passes the
# author's address on in X-Forwarded-For, so name the web server here
# ("loopback" when it runs on the same host); otherwise posts record the web
# server's address. Put a reverse proxy in front of the web server in
# production, or visitors can invent that header.`);

// ---- 2. topic page: title block, opening post, replies as one block ----
const card = `${dir}/forum-post-card.tsx`;
sub(card, `  accepted,
`, `  accepted,
  grouped = false,
`);
sub(card, `  accepted: boolean;
`, `  accepted: boolean;
  /** true inside the shared replies block, which draws the frame itself. */
  grouped?: boolean;
`);
sub(card, `      className={\`grid scroll-mt-24 overflow-hidden rounded-xl sm:grid-cols-[10rem_minmax(0,1fr)] \${
        accepted
          ? "bg-emerald-950/30 ring-1 ring-emerald-500/50"
          : visible
            ? "bg-card"
            : "bg-card/70"
      }\`}`, `      className={\`grid scroll-mt-24 sm:grid-cols-[10rem_minmax(0,1fr)] \${
        grouped
          ? ""
          : "overflow-hidden rounded-xl border border-white/[0.07]"
      } \${
        accepted
          ? "bg-emerald-950/30 ring-1 ring-emerald-500/50 ring-inset"
          : visible
            ? "bg-card"
            : "bg-card/70"
      }\`}`);

const page = "apps/web/src/app/community/forum/topics/[topicId]/page.tsx";
sub(page, `          <header className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-4">`, `          <header className="flex flex-col gap-3 rounded-xl border border-white/[0.07] bg-card p-4 sm:flex-row sm:flex-wrap sm:items-start sm:gap-4 sm:p-5">`);

const props = `                topicAuthorId={topic.author?.id ?? ""}
                curatorId={topic.curatorId ?? null}
                topicId={topic.id}
                abilities={abilities}
                topicState={topic.state}
                topicTitle={topic.title}
                allowsGatedContent={forum?.allowsGatedContent ?? false}
                banRules={banRules}
                accepted={post.id === topic.acceptedAnswerPostId}
                viewerId={viewer?.id ?? null}
                canReply={canWrite}
                path={pageHref(page)}
              />`;
// The opening post stands above the reply controls.
sub(page, `          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">`, `          {openingPost ? renderPost(openingPost) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">`);
sub(page, `          <div className="space-y-3">
            {posts.items.map((post) => (
              <ForumPostCard
                key={post.id}
                post={post}
${props}
            ))}
          </div>`, `          {replyPosts.length ? (
            <section
              aria-label="Відповіді"
              className="divide-y divide-white/[0.07] overflow-hidden rounded-xl border border-white/[0.07] bg-card"
            >
              {replyPosts.map((post) => renderPost(post, true))}
            </section>
          ) : null}`);
sub(page, `  const lastNumber = Math.max(0, ...posts.items.map((post) => post.number));`, `  const lastNumber = Math.max(0, ...posts.items.map((post) => post.number));
  const openingPost = posts.items.find((post) => post.number === 1);
  const replyPosts = posts.items.filter((post) => post.number !== 1);`);
sub(page, `  return (
    <DssApplicationShell
      pageTitle={{ pathname: path, title: topic.title }}`, `  const renderPost = (
    post: (typeof posts.items)[number],
    grouped = false,
  ) => (
    <ForumPostCard
      key={post.id}
      post={post}
      grouped={grouped}
${props.replace(/^ {10}/gm, "")}
  );

  return (
    <DssApplicationShell
      pageTitle={{ pathname: path, title: topic.title }}`);
