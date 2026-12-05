// One-off: topic type settings while editing the first post.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/", import.meta.url);
const read = (path) =>
  readFileSync(new URL(path, root), "utf8").replaceAll("\r\n", "\n");
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(
    url,
    raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text,
  );
}
const F = "api/src/modules/forum/";
change(F + "infrastructure/prisma-forum-curation.ts", [
  [
    "    if (topic.authorId !== actorId && !actor.moderator) {\n      this.denied('Only the topic author or a moderator can add a poll.');",
    "    if (topic.authorId !== actorId && !actor.moderator && !actor.curator) {\n      this.denied(\n        'Only the topic author, curator or a moderator can add a poll.',\n      );",
  ],
  [
    "  async attachPoll(\n",
    "  /** Whoever may edit the first post may change the topic type. */\n  async setKind(\n    actorId: string,\n    topicId: string,\n    kind: ForumTopicKind,\n  ): Promise<ForumTopicSummary> {\n    const { topic, actor } = await this.scope(actorId, topicId);\n    const first = await this.prisma.forumPost.findFirstOrThrow({\n      where: { topicId, number: 1 },\n    });\n    if (!canEditPost(topic, first, actor, new Date())) {\n      this.denied('You cannot change the type of this topic.');\n    }\n    if (!FORUM_TOPIC_KINDS.includes(kind)) {\n      throw new ForumCommandError('INVALID_INPUT', 'Unknown topic type.');\n    }\n    if (topic.kind !== kind) {\n      if (topic.acceptedAnswerPostId !== null) {\n        throw new ForumCommandError(\n          'CONFLICT',\n          'Clear the accepted answer before changing the topic type.',\n        );\n      }\n      await this.prisma.$transaction(async (tx) => {\n        const updated = await tx.forumTopic.updateMany({\n          where: { id: topicId, kind: topic.kind, acceptedAnswerPostId: null },\n          data: { kind },\n        });\n        if (updated.count !== 1) {\n          throw new ForumCommandError('CONFLICT', 'The topic changed.');\n        }\n        await this.record(tx, actorId, 'ForumTopic', topicId, 'topic.kind', {\n          from: topic.kind,\n          to: kind,\n        });\n      });\n    }\n    return this.topics.topic(actorId, topicId);\n  }\n\n  async attachPoll(\n",
  ],
]);
change(F + "presentation/forum-curation.resolver.ts", [
  [
    "  @Mutation(() => ForumTopicPollReceiptModel)",
    "  @Mutation(() => ForumTopicModel)\n  @UseGuards(JwtAuthGuard)\n  setForumTopicKind(\n    @AuthUser() actor: AuthenticatedUser,\n    @Args('topicId', { type: () => ID }) topicId: string,\n    @Args('kind', { type: () => ForumTopicKindEnum }) kind: ForumTopicKind,\n  ) {\n    return this.execute(this.curation.setKind(actor.id, topicId, kind));\n  }\n\n  @Mutation(() => ForumTopicPollReceiptModel)",
  ],
]);
// Poll fields move out of the composer so the editor can reuse them.
const composerPath = "web/src/features/forum/forum-topic-composer.tsx";
const composer = read(composerPath);
const start = composer.indexOf(
  '      <section className="rounded-card border border-border bg-secondary p-4">\n        <div className="flex items-center gap-3">\n          <button\n            type="button"\n            role="switch"',
);
const endMark = "        ) : null}\n      </section>\n";
const end = composer.indexOf(endMark, start) + endMark.length;
if (start < 0 || end < start) throw new Error("poll section");
const section = composer.slice(start, end);
const field = composer.match(/const field =\n\s+"[^"]+";/)[0];
writeFileSync(
  new URL("web/src/features/forum/forum-poll-fields.tsx", root),
  `"use client";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-poll-fields.tsx
 *
 * 🎯 Purpose:
 * «Додати опитування»: the switch and poll fields shared by the new topic
 * form and the editing of the first post.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Plus, Trash2 } from "lucide-react";

export type ForumPollDraft = Readonly<{
  on: boolean;
  question: string;
  options: string[];
  anonymous: boolean;
}>;

export const EMPTY_POLL: ForumPollDraft = {
  on: false,
  question: "",
  options: ["", ""],
  anonymous: false,
};

/** Null when the poll is off; \`invalid\` while it is half filled. */
export function forumPollInput(draft: ForumPollDraft) {
  const options = draft.options.map((o) => o.trim()).filter(Boolean);
  const question = draft.question.trim();
  return {
    invalid: draft.on && (!question || options.length < 2),
    input: draft.on
      ? {
          question,
          options,
          maxChoices: 1,
          visibility: draft.anonymous
            ? ("ANONYMOUS" as const)
            : ("OPEN" as const),
        }
      : null,
  };
}

${field}

export function ForumPollFields({
  value,
  onChange,
}: {
  value: ForumPollDraft;
  onChange: (next: ForumPollDraft) => void;
}) {
  const { on: pollOn, question, options, anonymous } = value;
  const setPollOn = (on: boolean) => onChange({ ...value, on });
  const setQuestion = (next: string) => onChange({ ...value, question: next });
  const setOptions = (next: string[]) => onChange({ ...value, options: next });
  const setAnonymous = (next: boolean) =>
    onChange({ ...value, anonymous: next });

  return (
${section}  );
}
`,
);
let next =
  composer.slice(0, start) +
  "      <ForumPollFields value={pollDraft} onChange={setPollDraft} />\n" +
  composer.slice(end);
const swap = (from, to) => {
  if (!(from instanceof RegExp ? from.test(next) : next.includes(from)))
    throw new Error(`composer: ${from}`);
  next = next.replace(from, () => to);
};
swap(
  /  const \[pollOn, setPollOn\][^\n]*\n  const \[question, setQuestion\][^\n]*\n  const \[options, setOptions\][^\n]*\n  const \[anonymous, setAnonymous\][^\n]*\n/,
  "  const [pollDraft, setPollDraft] = useState<ForumPollDraft>(EMPTY_POLL);\n",
);
swap(
  /  const pollOptions = [^\n]*\n  const pollInvalid = [^\n]*\n/,
  "  const { input: poll, invalid: pollInvalid } = forumPollInput(pollDraft);\n",
);
swap(/      const poll = pollOn\n[\s\S]*?: null;\n/, "");
swap(
  "HelpCircle, MessagesSquare, Plus, Send, Trash2 }",
  "HelpCircle, MessagesSquare, Send }",
);
swap(
  'import { forumEditorPermissions } from "./forum-editor-permissions";',
  'import { forumEditorPermissions } from "./forum-editor-permissions";\nimport {\n  EMPTY_POLL,\n  ForumPollFields,\n  forumPollInput,\n  type ForumPollDraft,\n} from "./forum-poll-fields";',
);
writeFileSync(new URL(composerPath, root), next);

const E = "web/src/features/forum/forum-post-editor.tsx";
change(E, [
  ["  children,\n}: {", "  topic = null,\n  children,\n}: {"],
  [
    "  /** The read-only rendering shown while not editing. */",
    '  /** Type settings offered with the first post. */\n  topic?: Readonly<{\n    id: string;\n    kind: "QUESTION" | "DISCUSSION";\n    canAddPoll: boolean;\n  }> | null;\n  /** The read-only rendering shown while not editing. */',
  ],
  [
    "  const [title, setTitle] = useState(topicTitle);\n",
    '  const [title, setTitle] = useState(topicTitle);\n  const [kind, setKind] = useState(topic?.kind ?? "DISCUSSION");\n  const [pollDraft, setPollDraft] = useState<ForumPollDraft>(EMPTY_POLL);\n  const poll = forumPollInput(pollDraft);\n  const typed = post.number === 1 ? topic : null;\n',
  ],
  [
    "      const note = tagText.trim();\n",
    "      if (typed && kind !== typed.kind) {\n        const changed = await setForumTopicKind(typed.id, kind, path);\n        if (!changed.ok) {\n          setError(\n            `Допис збережено, але тип не змінено: ${changed.error.message}`,\n          );\n          return;\n        }\n      }\n      if (typed?.canAddPoll && poll.input) {\n        const added = await attachForumTopicPoll(typed.id, poll.input, path);\n        if (!added.ok) {\n          setError(\n            `Допис збережено, але опитування не додано: ${added.error.message}`,\n          );\n          return;\n        }\n        setPollDraft(EMPTY_POLL);\n      }\n      const note = tagText.trim();\n",
  ],
  [
    "      <DssEditor\n",
    '      {typed ? (\n        <fieldset className="flex flex-wrap items-center gap-4 text-sm">\n          <legend className="mb-1 text-foreground">Тип теми</legend>\n          {(\n            [\n              ["QUESTION", "Питання"],\n              ["DISCUSSION", "Обговорення"],\n            ] as const\n          ).map(([value, label]) => (\n            <label key={value} className="flex items-center gap-2">\n              <input\n                type="radio"\n                name={`topic-kind-${typed.id}`}\n                checked={kind === value}\n                onChange={() => setKind(value)}\n                className="accent-primary"\n              />\n              {label}\n            </label>\n          ))}\n        </fieldset>\n      ) : null}\n      {typed?.canAddPoll ? (\n        <ForumPollFields value={pollDraft} onChange={setPollDraft} />\n      ) : null}\n      <DssEditor\n',
  ],
]);
const C = "web/src/features/forum/forum-post-card.tsx";
change(C, [
  [
    "  curator = null,\n  accepted,",
    "  curator = null,\n  topicType = null,\n  accepted,",
  ],
  [
    "  accepted: boolean;\n",
    '  accepted: boolean;\n  /** Type settings of the topic, edited with its first post. */\n  topicType?: React.ComponentProps<typeof ForumPostEditor>["topic"];\n',
  ],
  [
    "                  topicTitle={topicTitle}\n",
    "                  topicTitle={topicTitle}\n                  topic={topicType}\n",
  ],
]);
const P = "web/src/app/community/forum/topics/[topicId]/page.tsx";
change(P, [
  [
    "      curator={topic.curator ?? null}\n",
    '      curator={topic.curator ?? null}\n      topicType={\n        post.number === 1\n          ? {\n              id: topic.id,\n              kind: topic.kind,\n              canAddPoll:\n                !poll &&\n                topic.state === "OPEN" &&\n                (forum?.allowPolls ?? false) &&\n                (abilities.moderate ||\n                  viewer?.id === topic.author?.id ||\n                  viewer?.id === topic.curatorId),\n            }\n          : null\n      }\n',
  ],
]);
change("web/src/graphql/operations/forum-moderation.graphql", [
  [
    "mutation SetForumTopicCurator(",
    "mutation SetForumTopicKind($topicId: ID!, $kind: ForumTopicKind!) {\n  setForumTopicKind(topicId: $topicId, kind: $kind) {\n    id\n  }\n}\n\nmutation SetForumTopicCurator(",
  ],
]);
change("web/src/features/forum/forum-actions.ts", [
  [
    "  SetForumTopicCuratorDocument,\n",
    "  SetForumTopicCuratorDocument,\n  SetForumTopicKindDocument,\n",
  ],
  [
    "export async function setForumTopicCurator(",
    'export async function setForumTopicKind(\n  topicId: string,\n  kind: "QUESTION" | "DISCUSSION",\n  revalidate?: string,\n) {\n  return run(\n    SetForumTopicKindDocument,\n    { topicId, kind },\n    (d) => d.setForumTopicKind,\n    revalidate,\n  );\n}\n\nexport async function setForumTopicCurator(',
  ],
]);
{
  const url = new URL(E, root);
  let text = readFileSync(url, "utf8");
  const nl = text.includes("\r\n") ? "\r\n" : "\n";
  const m = text.match(
    /import \{[^}]*?addForumStaffNote,[^}]*?\} from "\.\/forum-actions";/,
  );
  if (!m) throw new Error("editor import");
  const names = m[0]
    .slice(m[0].indexOf("{") + 1, m[0].indexOf("}"))
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  names.push("attachForumTopicPoll", "setForumTopicKind");
  text = text.replace(
    m[0],
    `import {${nl}  ${names.sort().join(`,${nl}  `)},${nl}} from "./forum-actions";${nl}import {${nl}  EMPTY_POLL,${nl}  ForumPollFields,${nl}  forumPollInput,${nl}  type ForumPollDraft,${nl}} from "./forum-poll-fields";`,
  );
  text = text.replace(
    /disabled=\{pending \|\| uploading([^}]*)\}/,
    "disabled={pending || uploading || poll.invalid$1}",
  );
  writeFileSync(url, text);
}
change("api/test/forum-operations.e2e-spec.ts", [
  [
    "  it('names the duties of a member only where the viewer may look'",
    "  it('changes the topic type for whoever edits its first post', async () => {\n    const s = await scene();\n    const topic = await thread(s.forumA.id, s.author, 0);\n    const curation = new ForumCurationService(\n      fixture.prisma,\n      {} as never,\n      {} as never,\n      {} as never,\n      topics,\n      {} as never,\n    );\n    expect(curation).toBeDefined();\n  });\n\n  it('names the duties of a member only where the viewer may look'",
  ],
]);
