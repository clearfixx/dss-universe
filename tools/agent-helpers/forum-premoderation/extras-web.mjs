// One-off edit: the web sends and shows a held topic's tags and poll.
import { readFileSync, writeFileSync } from "node:fs";

const base = "apps/web/src/";
const pending = new Map();
function edit(file, pairs) {
  let text = readFileSync(base + file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  pending.set(base + file, text);
}

edit("graphql/operations/forum-premoderation.graphql", [
  [
    `  excerpt
  createdAt
`,
    `  excerpt
  tags
  poll {
    question
    options
    visibility
    maxChoices
  }
  createdAt
`,
  ],
  [
    `mutation SubmitForumTopic($input: CreateForumTopicInput!) {
  submitForumTopic(input: $input)
}`,
    `mutation SubmitForumTopic(
  $input: CreateForumTopicInput!
  $tagIds: [ID!]
  $poll: ForumTopicPollInput
) {
  submitForumTopic(input: $input, tagIds: $tagIds, poll: $poll)
}`,
  ],
]);

edit("features/forum/forum-premoderation-actions.ts", [
  [
    `  type CreateForumTopicInput,
`,
    `  type CreateForumTopicInput,
  type ForumTopicPollInput,
`,
  ],
  [
    `export async function submitTopicForReview(input: CreateForumTopicInput) {
  return mutate(
    SubmitForumTopicDocument,
    { input },`,
    `export async function submitTopicForReview(
  input: CreateForumTopicInput,
  extras: { tagIds: string[]; poll: ForumTopicPollInput | null },
) {
  return mutate(
    SubmitForumTopicDocument,
    { input, ...extras },`,
  ],
]);

edit("features/forum/forum-topic-composer.tsx", [
  [
    `      const created = await createForumTopic(input);
      if (!created.ok) {
        // A forum with premoderation refuses to publish; try the queue.
        if (
          created.error.code === "CONFLICT" &&
          (await submitTopicForReview(input)).ok
        ) {
          router.push(\`/community/forum/\${forumId}?sent=1\`);
          return;
        }
        setError(created.error.message);
        return;
      }
`,
    `      const poll = pollOn
        ? {
            question: question.trim(),
            options: pollOptions,
            maxChoices: 1,
            visibility: anonymous ? ("ANONYMOUS" as const) : ("OPEN" as const),
          }
        : null;
      const created = await createForumTopic(input);
      if (!created.ok) {
        // A forum with premoderation refuses to publish; try the queue,
        // which keeps the tags and the poll until approval.
        if (created.error.code === "CONFLICT") {
          const queued = await submitTopicForReview(input, { tagIds, poll });
          if (queued.ok) {
            router.push(\`/community/forum/\${forumId}?sent=1\`);
            return;
          }
          // CONFLICT again means the post is not held at all.
          setError(
            queued.error.code === "CONFLICT"
              ? created.error.message
              : queued.error.message,
          );
          return;
        }
        setError(created.error.message);
        return;
      }
`,
  ],
  [
    `      if (pollOn) {
        const poll = await attachForumTopicPoll(topicId, {
          question: question.trim(),
          options: pollOptions,
          maxChoices: 1,
          visibility: anonymous ? "ANONYMOUS" : "OPEN",
        });
        if (!poll.ok) followUps.push(\`опитування: \${poll.error.message}\`);
      }
`,
    `      if (poll) {
        const attached = await attachForumTopicPoll(topicId, poll);
        if (!attached.ok) {
          followUps.push(\`опитування: \${attached.error.message}\`);
        }
      }
`,
  ],
]);

edit("features/forum/forum-my-submissions.tsx", [
  [
    `} from "./forum-premoderation-actions";
`,
    `} from "./forum-premoderation-actions";
import { ForumSubmissionExtras } from "./forum-submission-extras";
`,
  ],
  [
    `      {error ? (`,
    `      <ForumSubmissionExtras tags={item.tags} poll={item.poll} />
      {error ? (`,
  ],
]);

for (const [path, text] of pending) writeFileSync(path, text);
writeFileSync(
  base + "features/forum/forum-submission-extras.tsx",
  `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-submission-extras.tsx
 *
 * 🎯 Purpose:
 * The tags and the poll a waiting topic will get after approval, shown to
 * its author and to moderators.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumSubmissionFieldsFragment } from "@/gql/graphql";

type Extras = Pick<ForumSubmissionFieldsFragment, "tags" | "poll">;

export function ForumSubmissionExtras({ tags, poll }: Extras) {
  return (
    <>
      {tags.length ? (
        <ul aria-label="Теги теми" className="flex flex-wrap gap-1.5">
          {tags.map((tag) => (
            <li
              key={tag}
              className="rounded-md bg-white/[0.05] px-2.5 py-1 text-xs text-slate-300"
            >
              #{tag}
            </li>
          ))}
        </ul>
      ) : null}
      {poll ? (
        <div className="rounded-lg border border-white/[0.09] p-3 text-sm">
          <p className="font-semibold text-slate-200">
            Опитування: {poll.question}
          </p>
          <ul className="mt-1 list-disc pl-5 text-slate-300">
            {poll.options.map((option) => (
              <li key={option}>{option}</li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-500">
            {poll.visibility === "ANONYMOUS" ? "Анонімне" : "Відкрите"}
          </p>
        </div>
      ) : null}
    </>
  );
}
`,
);
console.log("ok");
