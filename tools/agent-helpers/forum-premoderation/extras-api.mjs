// One-off edit: held topics keep tags and a poll. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const base = "apps/api/src/modules/";
const pending = new Map();
function edit(file, pairs) {
  let text = readFileSync(base + file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  pending.set(base + file, text);
}

edit("interactions/contracts/poll-commands.contract.ts", [
  [
    `export interface PollCommands {
`,
    `export type PollDraft = Omit<
  CreatePoll,
  'interactionTargetId' | 'createdById'
>;

export interface PollCommands {
  /** Validates and trims a definition that will be created later. */
  checkPoll(draft: PollDraft): PollDraft;
`,
  ],
]);
edit("interactions/index.ts", [
  [
    `  type PollCommands,
`,
    `  type PollCommands,
  type PollDraft,
`,
  ],
]);

edit("forum/infrastructure/prisma-forum-curation.ts", [
  [
    `  type PollCommands,
`,
    `  type PollCommands,
  type PollDraft,
`,
  ],
  [
    `  async attachPoll(`,
    `  /**
   * Checks the tags and the poll of a topic that does not exist yet, so a
   * waiting post never promises what its forum cannot take.
   */
  async checkNewTopicExtras(
    forumId: string,
    extras: { tagIds: string[]; poll: PollDraft | null },
  ): Promise<{ tagIds: string[]; poll: PollDraft | null }> {
    const tagIds = normalizeTopicTagIds(extras.tagIds);
    const active = await this.activeTagIds(forumId, tagIds);
    if (active.length !== tagIds.length) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        "Tags must come from the forum's active curated list.",
      );
    }
    if (!extras.poll) return { tagIds, poll: null };
    const forum = await this.prisma.forum.findUnique({
      where: { id: forumId },
      select: { allowPolls: true },
    });
    if (!forum?.allowPolls) {
      this.denied('Polls are turned off in this section.');
    }
    return { tagIds, poll: this.polls.checkPoll(extras.poll) };
  }

  /** The subset of the given tags the forum still offers. */
  async activeTagIds(forumId: string, tagIds: string[]): Promise<string[]> {
    if (!tagIds.length) return [];
    const rows = await this.prisma.forumTag.findMany({
      where: { id: { in: tagIds }, forumId, active: true },
      select: { id: true },
    });
    return rows.map(({ id }) => id);
  }

  async attachPoll(`,
  ],
]);

edit("forum/infrastructure/prisma-forum-premoderation.ts", [
  [
    ` * • keeps a rejected one visible to its author with the reason.
`,
    ` * • keeps a rejected one visible to its author with the reason;
 * • keeps a new topic's tags and poll and adds them after approval.
`,
  ],
  [
    ` * claims the row first, so two moderators cannot publish it twice.
`,
    ` * claims the row first, so two moderators cannot publish it twice. Tags and a
 * poll are added after publication: if one can no longer be added, the topic
 * stays published and the failure is audited.
`,
  ],
  [
    `import { PrismaService, type TransactionClient } from '@api/core/database';
`,
    `import { PrismaService, type TransactionClient } from '@api/core/database';
import type { PollDraft } from '@api/modules/interactions';
`,
  ],
  [
    `import { ForumTopicsService } from './prisma-forum-topics';
`,
    `import { ForumCurationService } from './prisma-forum-curation';
import { ForumTopicsService } from './prisma-forum-topics';
`,
  ],
  [
    `      title: string;
      documentJson: string;
    }
`,
    `      title: string;
      documentJson: string;
      tagIds?: string[];
      poll?: PollDraft | null;
    }
`,
  ],
  [
    `  documentJson: string;
  excerpt: string;
  createdAt: Date;
`,
    `  documentJson: string;
  excerpt: string;
  /** Labels of the tags a new topic will get. */
  tags: string[];
  poll: PollDraft | null;
  createdAt: Date;
`,
  ],
  [
    `    private readonly topics: ForumTopicsService,
  ) {}`,
    `    private readonly topics: ForumTopicsService,
    private readonly curation: ForumCurationService,
  ) {}`,
  ],
  [
    `    const { forumId, excerpt } = await this.check(authorId, draft);
    const id`,
    `    const { forumId, excerpt } = await this.check(authorId, draft);
    const payload =
      'topicId' in draft
        ? draft
        : {
            ...draft,
            ...(await this.curation.checkNewTopicExtras(forumId, {
              tagIds: draft.tagIds ?? [],
              poll: draft.poll ?? null,
            })),
          };
    const id`,
  ],
  [
    `          payload: draft,
          excerpt,
          ipAddress`,
    `          payload,
          excerpt,
          ipAddress`,
  ],
  [
    `    let postId: string;
    try {
      const draft = draftOf(row);
`,
    `    let postId: string;
    let topicId: string | null = null;
    const draft = draftOf(row);
    try {
`,
  ],
  [
    `      postId =
        'topicId' in draft
          ? (await this.topics.reply(row.authorId, draft, client, 'approve')).id
          : (
              await this.topics.createTopic(
                row.authorId,
                draft,
                client,
                'approve',
              )
            ).firstPostId;
`,
    `      if ('topicId' in draft) {
        postId = (
          await this.topics.reply(row.authorId, draft, client, 'approve')
        ).id;
      } else {
        const created = await this.topics.createTopic(
          row.authorId,
          draft,
          client,
          'approve',
        );
        postId = created.firstPostId;
        topicId = created.id;
      }
`,
  ],
  [
    `      );
    });
    return { postId };
  }
`,
    `      );
    });
    if (topicId && !('topicId' in draft)) {
      await this.addExtras(actorId, id, row, topicId, draft);
    }
    return { postId };
  }

  /** Adds what the author chose, as the author; never undoes publication. */
  private async addExtras(
    actorId: string,
    submissionId: string,
    row: Pick<Row, 'authorId' | 'forumId'>,
    topicId: string,
    draft: { tagIds?: string[]; poll?: PollDraft | null },
  ) {
    const failed: string[] = [];
    const chosen = draft.tagIds ?? [];
    if (chosen.length) {
      try {
        // A tag retired while the post waited is left out.
        const tagIds = await this.curation.activeTagIds(row.forumId, chosen);
        if (tagIds.length !== chosen.length) failed.push('retired-tags');
        if (tagIds.length) {
          await this.curation.setTopicTags(row.authorId, topicId, tagIds);
        }
      } catch {
        failed.push('tags');
      }
    }
    if (draft.poll) {
      try {
        await this.curation.attachPoll(row.authorId, topicId, draft.poll);
      } catch {
        failed.push('poll');
      }
    }
    if (!failed.length) return;
    await this.prisma.$transaction((tx) =>
      this.record(
        tx,
        actorId,
        'ForumSubmission',
        submissionId,
        'forum.submission_extras_failed',
        { topicId, failed: failed.join(',') },
      ),
    );
  }
`,
  ],
  [
    `    return rows.map((row) => {
      const draft = draftOf(row);
`,
    `    const chosen = rows.flatMap((row) => {
      const draft = draftOf(row);
      return 'topicId' in draft ? [] : (draft.tagIds ?? []);
    });
    const labels = new Map(
      (chosen.length
        ? await this.prisma.forumTag.findMany({
            where: { id: { in: chosen } },
            select: { id: true, label: true },
          })
        : []
      ).map(({ id, label }) => [id, label]),
    );
    return rows.map((row) => {
      const draft = draftOf(row);
`,
  ],
  [
    `        excerpt: row.excerpt,
        createdAt`,
    `        excerpt: row.excerpt,
        tags: ('topicId' in draft ? [] : (draft.tagIds ?? [])).flatMap(
          (tagId) => labels.get(tagId) ?? [],
        ),
        poll: 'topicId' in draft ? null : (draft.poll ?? null),
        createdAt`,
  ],
]);

edit("forum/presentation/forum-curation.resolver.ts", [
  [`class ForumTopicPollInput {`, `export class ForumTopicPollInput {`],
]);

edit("forum/presentation/forum-premoderation.resolver.ts", [
  [
    `import { ForumMemberModel } from './forum-read-models.resolver';
`,
    `import { ForumTopicPollInput } from './forum-curation.resolver';
import { ForumMemberModel } from './forum-read-models.resolver';
`,
  ],
  [
    `@ObjectType('ForumSubmission')
class`,
    `@ObjectType('ForumSubmissionPoll')
class SubmissionPollModel {
  @Field() question!: string;
  @Field(() => [String]) options!: string[];
  @Field(() => String, { description: 'OPEN or ANONYMOUS' })
  visibility!: string;
  @Field(() => Int) maxChoices!: number;
}

@ObjectType('ForumSubmission')
class`,
  ],
  [
    `  @Field() excerpt!: string;
`,
    `  @Field() excerpt!: string;
  @Field(() => [String]) tags!: string[];
  @Field(() => SubmissionPollModel, { nullable: true })
  poll!: SubmissionPollModel | null;
`,
  ],
  [
    `    @Args('input') input: CreateForumTopicInput,
    @Context() ctx: ClientContext,
  ) {
    return this.execute(
      this.premoderation.submit(actor.id, { ...input }, clientInfo(ctx)),
    );
`,
    `    @Args('input') input: CreateForumTopicInput,
    @Context() ctx: ClientContext,
    @Args('tagIds', { type: () => [ID], nullable: true }) tagIds?: string[],
    @Args('poll', { type: () => ForumTopicPollInput, nullable: true })
    poll?: ForumTopicPollInput,
  ) {
    return this.execute(
      this.premoderation.submit(
        actor.id,
        { ...input, tagIds: tagIds ?? [], poll: poll ? { ...poll } : null },
        clientInfo(ctx),
      ),
    );
`,
  ],
]);

for (const name of ["forum-curation", "forum-points"]) {
  edit(`../../test/${name}.e2e-spec.ts`, [
    [
      `{ createPoll: (command) => polls.create(command) },`,
      `{
        createPoll: (command) => polls.create(command),
        checkPoll: (draft) => draft,
      },`,
    ],
  ]);
}

for (const [path, text] of pending) writeFileSync(path, text);
console.log(`${pending.size} files edited`);
