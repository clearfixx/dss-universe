// One-off edit: auto-hiding reported posts (API). Run from the repository root.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const base = "apps/api/";
const forum = "src/modules/forum/";
const pending = new Map();
function edit(file, pairs) {
  let text =
    pending.get(base + file) ??
    readFileSync(base + file, "utf8").replaceAll("\r\n", "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${file}: ${from.slice(0, 60)}`);
    text = text.replace(from, () => to);
  }
  pending.set(base + file, text);
}

edit("prisma/schema.prisma", [
  [
    `  moderationReason  String?
  purgedAt          DateTime?`,
    `  moderationReason  String?
  /// Set while enough reports keep the text from readers; the state stays.
  autoHiddenAt      DateTime?
  purgedAt          DateTime?`,
  ],
  [
    `/// The platform switch; no row means signatures are allowed.
`,
    `/// How many reporters hide a post; no row means the default, 0 turns it off.
model ForumReportSettings {
  id                String   @id
  autoHideThreshold Int
  updatedById       String
  updatedAt         DateTime @updatedAt

  @@map("forum_report_settings")
}

/// The platform switch; no row means signatures are allowed.
`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-reports.ts", [
  [
    ` * • every decision is audited.
`,
    ` * • hides the text of a post once enough different members report it;
 * • every decision is audited.
`,
  ],
  [
    ` * moderation transaction. Reporter names are for moderators only.
`,
    ` * moderation transaction. Reporter names are for moderators only. Auto-hiding
 * never changes the post state, so counters and the topic stay as they are.
`,
  ],
  [
    `import { ForumCommandError } from '../domain/errors/forum-command.error';
`,
    `import { ForumCommandError } from '../domain/errors/forum-command.error';
import {
  AUTOHIDE_DEFAULT_THRESHOLD,
  AUTOHIDE_MAX_THRESHOLD,
  reporterCountsSince,
} from '../domain/forum-autohide.rules';
`,
  ],
  [
    `  /** The reason named most often. */`,
    `  /** The text is already hidden from readers by the reports. */
  autoHidden: boolean;
  /** The reason named most often. */`,
  ],
  [
    `  async report(`,
    `  async autoHideThreshold(): Promise<number> {
    const row = await this.prisma.forumReportSettings.findUnique({
      where: { id: SETTINGS_ID },
      select: { autoHideThreshold: true },
    });
    return row?.autoHideThreshold ?? AUTOHIDE_DEFAULT_THRESHOLD;
  }

  /** Administrators choose the threshold; 0 turns auto-hiding off. */
  async setAutoHideThreshold(
    actorId: string,
    threshold: number,
  ): Promise<number> {
    const viewer = await this.viewer(actorId);
    if (!viewer.seesAllCategories) this.denied();
    if (
      !Number.isInteger(threshold) ||
      threshold < 0 ||
      threshold > AUTOHIDE_MAX_THRESHOLD
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        \`The threshold is 0 to \${AUTOHIDE_MAX_THRESHOLD}.\`,
      );
    }
    await this.prisma.$transaction(async (tx) => {
      await tx.forumReportSettings.upsert({
        where: { id: SETTINGS_ID },
        create: {
          id: SETTINGS_ID,
          autoHideThreshold: threshold,
          updatedById: actorId,
        },
        update: { autoHideThreshold: threshold, updatedById: actorId },
      });
      await this.audit.append(tx, {
        action: 'forum.report_settings_updated',
        actorType: 'USER',
        actorId,
        targetType: 'ForumReportSettings',
        targetId: SETTINGS_ID,
        metadata: { autoHideThreshold: threshold },
      });
    });
    return threshold;
  }

  async report(`,
  ],
  [
    `    await this.prisma.$transaction(async (tx) => {
      // The partial unique index`,
    `    // Posts of the team are only queued, never hidden automatically.
    const threshold = (await this.moderates(
      await this.viewers.read(post.authorId, new Date()),
      post.topicId,
    ))
      ? 0
      : await this.autoHideThreshold();
    await this.prisma.$transaction(async (tx) => {
      // Serialises reports of one post, so the count below is complete.
      await tx.$queryRaw\`SELECT "id" FROM "forum_posts" WHERE "id" = \${postId} FOR UPDATE\`;
      // The partial unique index`,
  ],
  [
    `        category,
        number: post.number,
      });
    });
    return true;
  }
`,
    `        category,
        number: post.number,
      });
      if (threshold > 0) {
        await this.autoHide(tx, actorId, postId, post.number, threshold);
      }
    });
    return true;
  }

  /**
   * Counts the different members with an open report who are old enough.
   * Someone whose report of this post was once found false does not count,
   * so the same group cannot hide it again.
   */
  private async autoHide(
    tx: TransactionClient,
    actorId: string,
    postId: string,
    number: number,
    threshold: number,
  ) {
    const dismissed = await tx.forumPostReport.findMany({
      where: { postId, status: 'DISMISSED' },
      select: { reporterId: true },
    });
    const reporters = await tx.forumPostReport.count({
      where: {
        postId,
        status: 'OPEN',
        reporterId: { notIn: dismissed.map(({ reporterId }) => reporterId) },
        reporter: { createdAt: { lte: reporterCountsSince(new Date()) } },
      },
    });
    if (reporters < threshold) return;
    const hidden = await tx.forumPost.updateMany({
      where: { id: postId, state: 'VISIBLE', autoHiddenAt: null },
      data: { autoHiddenAt: new Date() },
    });
    if (hidden.count !== 1) return;
    await this.record(tx, actorId, postId, 'forum.post_auto_hidden', {
      reporters,
      threshold,
      number,
    });
  }
`,
  ],
  [
    `            plainText: true,
            topic: {`,
    `            plainText: true,
            autoHiddenAt: true,
            topic: {`,
  ],
  [
    `        category: row.category,
        reports: [],`,
    `        autoHidden: post.autoHiddenAt !== null,
        category: row.category,
        reports: [],`,
  ],
  [
    `      await this.record(tx, actorId, postId, 'forum.post_reports_dismissed', {`,
    `      // A false report gives the text back to readers.
      await tx.forumPost.updateMany({
        where: { id: postId },
        data: { autoHiddenAt: null },
      });
      await this.record(tx, actorId, postId, 'forum.post_reports_dismissed', {`,
  ],
  [
    `/** Newest open reports considered by the queue. */`,
    `const SETTINGS_ID = 'forum';
/** Newest open reports considered by the queue. */`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-moderation.ts", [
  [
    `            ? {
                state: 'VISIBLE',
                moderatedAt: null,`,
    `            ? {
                state: 'VISIBLE',
                autoHiddenAt: null,
                moderatedAt: null,`,
  ],
  [
    `            : {
                state: target,
`,
    `            : {
                state: target,
                // A moderator's decision replaces the automatic one.
                autoHiddenAt: null,
`,
  ],
]);

edit(forum + "domain/types/forum-topic.type.ts", [
  [
    `  documentJson: string | null;
  replyToNumber`,
    `  documentJson: string | null;
  /** Reports keep the text from readers until a moderator decides. */
  autoHidden: boolean;
  replyToNumber`,
  ],
]);

edit(forum + "presentation/forum-topics.resolver.ts", [
  [
    `  documentJson!: string | null;
  @Field(() => Int, { nullable: true }) replyToNumber`,
    `  documentJson!: string | null;
  @Field({
    description: 'Hidden by reports until a moderator decides.',
  })
  autoHidden!: boolean;
  @Field(() => Int, { nullable: true }) replyToNumber`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-topics.ts", [
  [
    `          this.postView(row, staff, notes.get(row.id) ?? []),`,
    `          this.postView(row, staff, notes.get(row.id) ?? [], viewer.subjectId),`,
  ],
  [
    `    staffNotes: ForumStaffNoteView[],
  ): ForumPostView {
    const showContent =
      row.state === 'VISIBLE' ||
      (staff && (row.state === 'HIDDEN' || row.state === 'DELETED'));`,
    `    staffNotes: ForumStaffNoteView[],
    viewerId: string | null = null,
  ): ForumPostView {
    const autoHidden = row.state === 'VISIBLE' && row.autoHiddenAt !== null;
    // While reports hide it, only the staff and the author read the text.
    const showContent =
      (row.state === 'VISIBLE' &&
        (!autoHidden || staff || row.authorId === viewerId)) ||
      (staff && (row.state === 'HIDDEN' || row.state === 'DELETED'));`,
  ],
  [
    `      documentJson: showContent ? JSON.stringify(row.document) : null,
`,
    `      documentJson: showContent ? JSON.stringify(row.document) : null,
      autoHidden,
`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-search.ts", [
  [
    `          WHERE p."topicId" = t."id" AND p."state" = 'VISIBLE'
            AND p."searchText"`,
    `          WHERE p."topicId" = t."id" AND p."state" = 'VISIBLE'
            AND p."autoHiddenAt" IS NULL
            AND p."searchText"`,
  ],
  [
    `          WHERE p."topicId" = t."id" AND p."state" = 'VISIBLE'
            AND p."document"`,
    `          WHERE p."topicId" = t."id" AND p."state" = 'VISIBLE'
            AND p."autoHiddenAt" IS NULL
            AND p."document"`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-subject-visibility.ts", [
  [
    `          select: { id: true, topicId: true, state: true },`,
    `          select: {
            id: true,
            topicId: true,
            state: true,
            authorId: true,
            autoHiddenAt: true,
          },`,
  ],
  [
    `      if (post.state === 'VISIBLE' && visibleTopics.has(post.topicId)) {`,
    `      const readable =
        post.autoHiddenAt === null ||
        viewer.moderatesAllCategories ||
        post.authorId === viewer.subjectId;
      if (
        post.state === 'VISIBLE' &&
        readable &&
        visibleTopics.has(post.topicId)
      ) {`,
  ],
]);

edit(forum + "presentation/forum-reports.resolver.ts", [
  [
    `  @Field() excerpt!: string;
  @Field(() => ForumReportCategory, {`,
    `  @Field() excerpt!: string;
  @Field({ description: 'The reports already hide the text from readers.' })
  autoHidden!: boolean;
  @Field(() => ForumReportCategory, {`,
  ],
  [
    `  @Mutation(() => Boolean)
  reportForumPost(`,
    `  @Query(() => Int, {
    description: 'Reporters needed to hide a post; 0 means off.',
  })
  forumAutoHideThreshold() {
    return this.reports.autoHideThreshold();
  }

  @Mutation(() => Int)
  setForumAutoHideThreshold(
    @AuthUser() actor: AuthenticatedUser,
    @Args('threshold', { type: () => Int }) threshold: number,
  ) {
    return this.execute(
      this.reports.setAutoHideThreshold(actor.id, threshold),
    );
  }

  @Mutation(() => Boolean)
  reportForumPost(`,
  ],
]);

edit("test/forum-admin-settings.e2e-spec.ts", [
  [
    `  it('keeps the tags and the poll of a held topic'`,
    `  it('hides a post once enough established members report it', async () => {
    const { admin, categoryId, forumId } = await section();
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    const author = await user();
    await rested(author);
    const topic = await open(author, forumId, 'Reported opening post');
    const { id: postId } = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: topic.id, number: 1 },
      select: { id: true },
    });
    const established = async () => {
      const id = await user();
      await fixture.prisma.user.update({
        where: { id },
        data: { createdAt: new Date(Date.now() - 8 * 86_400_000) },
      });
      return id;
    };
    const flag = (id: string, post = postId) =>
      reports.report(id, post, ForumReportCategory.SPAM, null);
    const read = async (viewerId: string | null) =>
      (await topics.posts(viewerId, topic.id, 1, 20)).items[0];

    await expect(
      reports.setAutoHideThreshold(keeper, 2),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(reports.autoHideThreshold()).resolves.toBe(3);
    await reports.setAutoHideThreshold(admin, 2);

    // A fresh account reaches the queue but does not count.
    const first = await established();
    await flag(first);
    await flag(await user());
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });

    const second = await established();
    await flag(second);
    await expect(read(null)).resolves.toMatchObject({
      autoHidden: true,
      documentJson: null,
      state: 'VISIBLE',
    });
    for (const insider of [author, keeper]) {
      const seen = await read(insider);
      expect(seen.documentJson).not.toBeNull();
    }
    await expect(reports.queue(keeper, 10)).resolves.toMatchObject({
      items: [{ postId, autoHidden: true }],
    });

    // A dismissal gives the text back, and the same people cannot re-hide it.
    await reports.dismiss(keeper, postId);
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });
    await flag(first);
    await flag(second);
    await expect(read(null)).resolves.toMatchObject({ autoHidden: false });
    await flag(await established());
    await flag(await established());
    await expect(read(null)).resolves.toMatchObject({ autoHidden: true });

    // A post of the team is only queued.
    const teamTopic = await open(keeper, forumId, 'Reported team post');
    const teamPost = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: teamTopic.id },
      select: { id: true },
    });
    await flag(await established(), teamPost.id);
    await flag(await established(), teamPost.id);
    await expect(
      fixture.prisma.forumPost.findUniqueOrThrow({
        where: { id: teamPost.id },
      }),
    ).resolves.toMatchObject({ autoHiddenAt: null });
    await reports.setAutoHideThreshold(admin, 0);
  });

  it('keeps the tags and the poll of a held topic'`,
  ],
]);

for (const [path, text] of pending) writeFileSync(path, text);

writeFileSync(
  base + forum + "domain/forum-autohide.rules.ts",
  `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-autohide.rules.ts
 *
 * 🎯 Purpose:
 * Rules of auto-hiding reported posts (owner 2026-11-30): a configurable
 * number of different reporters whose accounts are older than 7 days.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export const AUTOHIDE_DEFAULT_THRESHOLD = 3;
export const AUTOHIDE_MAX_THRESHOLD = 50;
const REPORTER_MIN_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Accounts created at or before this moment count towards auto-hiding. */
export const reporterCountsSince = (now: Date): Date =>
  new Date(now.getTime() - REPORTER_MIN_AGE_MS);
`,
);

const migration = base + "prisma/migrations/20261130180000_add_forum_autohide";
mkdirSync(migration, { recursive: true });
writeFileSync(
  migration + "/migration.sql",
  `ALTER TABLE "forum_posts" ADD COLUMN "autoHiddenAt" TIMESTAMP(3);

CREATE TABLE "forum_report_settings" (
  "id" TEXT NOT NULL,
  "autoHideThreshold" INTEGER NOT NULL,
  "updatedById" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "forum_report_settings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "forum_report_settings_threshold"
    CHECK ("autoHideThreshold" BETWEEN 0 AND 50)
);
`,
);
console.log(pending.size, "files edited");
