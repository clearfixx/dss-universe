// One-off edit: creation modes in the topics service, schema, wiring and e2e.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const forum = "apps/api/src/modules/forum/";

edit(forum + "infrastructure/prisma-forum-topics.ts", [
  [
    `    client?: ForumClientInfo,
  ): Promise<{ topic: ForumTopicSummary; firstPostId: string }> {`,
    `    client?: ForumClientInfo,
    mode: ForumCreationMode = 'publish',
  ): Promise<{ topic: ForumTopicSummary; firstPostId: string }> {`,
  ],
  [
    `    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    const exempt = await this.cooldownExempt(viewer, forum.categoryId);
    const topicId = randomUUID();`,
    `    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    await this.requireNotHeld(mode, viewer, forum.categoryId, forum);
    // An approved post was written earlier: no cooldown applies to it.
    const exempt =
      mode === 'approve' ||
      (await this.cooldownExempt(viewer, forum.categoryId));
    const topicId = randomUUID();`,
  ],
  [
    `    client?: ForumClientInfo,
  ): Promise<ForumPostView> {
    const viewer = await this.authenticated(actorId);
    const { categoryId, allowsGatedContent, forum } = await this.visibleTopic(
      input.topicId,
      viewer,
    );`,
    `    client?: ForumClientInfo,
    mode: ForumCreationMode = 'publish',
  ): Promise<ForumPostView> {
    const viewer = await this.authenticated(actorId);
    const { categoryId, allowsGatedContent, forum, topic } =
      await this.visibleTopic(input.topicId, viewer);`,
  ],
  [
    `    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    const exempt = await this.cooldownExempt(viewer, categoryId);
    const postId = randomUUID();`,
    `    await this.requireAttachmentLimits(actorId, forum, mediaIds, []);
    // A reply that could never be published must not wait in the queue.
    if (mode === 'submit' && topic.state !== 'OPEN') {
      throw new ForumCommandError(
        'CONFLICT',
        'Replies are allowed only in open topics.',
      );
    }
    await this.requireNotHeld(mode, viewer, categoryId, forum);
    const exempt =
      mode === 'approve' || (await this.cooldownExempt(viewer, categoryId));
    const postId = randomUUID();`,
  ],
  [
    `  private async cooldownExempt(`,
    `  /**
   * Premoderation: a held post is reported instead of created. \`submit\`
   * only checks, so it never goes on to create anything.
   */
  private async requireNotHeld(
    mode: ForumCreationMode,
    viewer: ForumViewerFacts,
    categoryId: string,
    forum: { id: string; parentId: string | null; grant?: ForumAccessGrant },
  ): Promise<void> {
    if (mode === 'approve') return;
    if (await this.heldForReview(viewer, categoryId, forum)) {
      throw new ForumHeldForReview();
    }
    if (mode === 'submit') {
      throw new ForumCommandError(
        'CONFLICT',
        'Your posts here do not wait for approval.',
      );
    }
  }

  async heldForReview(
    viewer: ForumViewerFacts,
    categoryId: string,
    forum: { id: string; parentId: string | null; grant?: ForumAccessGrant },
  ): Promise<boolean> {
    const setting = await this.prisma.forumPremoderation.findUnique({
      where: { forumId: forum.id },
      select: { mode: true, threshold: true },
    });
    if (!setting || (await this.isModerator(viewer, categoryId, forum))) {
      return false;
    }
    const published = await this.prisma.forumPost.count({
      where: { authorId: viewer.subjectId!, state: 'VISIBLE' },
    });
    return isHeld(setting.mode, setting.threshold, published);
  }

  private async cooldownExempt(`,
  ],
  [
    `} from '../domain/forum-network.rules';`,
    `} from '../domain/forum-network.rules';
import {
  ForumHeldForReview,
  isHeld,
  type ForumCreationMode,
} from '../domain/forum-premoderation.rules';`,
  ],
]);

edit("apps/api/prisma/schema.prisma", [
  [
    `  followers            ForumFollow[]
`,
    `  followers            ForumFollow[]
  premoderation        ForumPremoderation?
  submissions          ForumSubmission[]
`,
  ],
  [
    `  forumSignature          ForumSignature?\n`,
    `  forumSignature          ForumSignature?
  forumSubmissions        ForumSubmission[]\n`,
  ],
  [
    `model ForumSignature {`,
    `enum ForumPremoderationMode {
  NEWCOMERS
  ALL
}

/// A forum with premoderation; no row means it is off.
model ForumPremoderation {
  forumId   String                 @id
  mode      ForumPremoderationMode
  threshold Int

  forum Forum @relation(fields: [forumId], references: [id], onDelete: Cascade)

  @@map("forum_premoderation")
}

enum ForumSubmissionStatus {
  PENDING
  PUBLISHING
  APPROVED
  REJECTED
}

/// A post waiting for approval; the real topic or reply is created only then.
model ForumSubmission {
  id              String                @id @default(uuid())
  forumId         String
  topicId         String?
  authorId        String
  status          ForumSubmissionStatus @default(PENDING)
  payload         Json
  excerpt         String
  ipAddress       String?
  userAgent       String?
  createdAt       DateTime              @default(now())
  decidedById     String?
  decidedAt       DateTime?
  rejectionReason String?
  publishedPostId String?

  forum  Forum @relation(fields: [forumId], references: [id], onDelete: Restrict)
  author User  @relation(fields: [authorId], references: [id], onDelete: Restrict)

  @@index([status, createdAt])
  @@index([authorId, status])
  @@map("forum_submissions")
}

model ForumSignature {`,
  ],
]);

edit(forum + "forum.module.ts", [
  [
    `    ForumSignaturesResolver,`,
    `    ForumSignaturesResolver,
    ForumPremoderationService,`,
  ],
  [
    `import { ForumSignaturesResolver } from './presentation/forum-signatures.resolver';`,
    `import { ForumSignaturesResolver } from './presentation/forum-signatures.resolver';
import { ForumPremoderationService } from './infrastructure/prisma-forum-premoderation';`,
  ],
]);

edit("apps/api/test/forum-admin-settings.e2e-spec.ts", [
  [
    `  let signatures: ForumSignaturesService;\n`,
    `  let signatures: ForumSignaturesService;\n  let premoderation: ForumPremoderationService;\n`,
  ],
  [
    `    signatures = new ForumSignaturesService(fixture.prisma, audit, viewers);\n`,
    `    signatures = new ForumSignaturesService(fixture.prisma, audit, viewers);
    premoderation = new ForumPremoderationService(
      fixture.prisma,
      audit,
      viewers,
      topics,
    );\n`,
  ],
  [
    `import { PrismaForumSearch }`,
    `import { ForumPremoderationService } from '@api/modules/forum/infrastructure/prisma-forum-premoderation';
import { PrismaForumSearch }`,
  ],
  [
    "  it('keeps unlisted sections out of lists",
    `  it('creates a held post only when a moderator approves it', async () => {
    const { admin, categoryId, forumId } = await section();
    const keeper = await user();
    await structure.assignModerator(admin, categoryId, keeper, forumId);
    const author = await user();
    const topic = await open(admin, forumId, 'Premoderated');
    await expect(
      premoderation.setSetting(keeper, forumId, 'ALL', 5),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await premoderation.setSetting(admin, forumId, 'ALL', 5);
    await rested(author);

    const draft = {
      topicId: topic.id,
      documentJson: 'held reply',
      replyToNumber: null,
      quotedNumbers: [],
    };
    const replies = () =>
      fixture.prisma.forumPost.count({ where: { topicId: topic.id } });
    await expect(topics.reply(author, draft)).rejects.toMatchObject({
      message: 'Posts in this forum wait for approval.',
    });
    // The team is never held, and cannot queue a post by mistake.
    await expect(premoderation.submit(keeper, draft)).rejects.toMatchObject({
      code: 'CONFLICT',
    });
    const id = await premoderation.submit(author, draft, {
      ipAddress: '10.0.0.9',
      userAgent: 'held-agent',
    });
    await expect(replies()).resolves.toBe(1);
    await expect(premoderation.queue(author, 10)).resolves.toMatchObject({
      total: 0,
    });
    await expect(premoderation.queue(keeper, 10)).resolves.toMatchObject({
      total: 1,
      items: [{ id, title: 'Premoderated', status: 'PENDING' }],
    });
    await expect(
      premoderation.approve(author, id),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    const { postId } = await premoderation.approve(keeper, id);
    await expect(replies()).resolves.toBe(2);
    await expect(
      fixture.prisma.forumPost.findUniqueOrThrow({ where: { id: postId } }),
    ).resolves.toMatchObject({ authorId: author, state: 'VISIBLE' });
    await expect(
      fixture.prisma.forumSubmission.findUniqueOrThrow({ where: { id } }),
    ).resolves.toMatchObject({
      status: 'APPROVED',
      ipAddress: null,
      userAgent: null,
    });
    await expect(premoderation.approve(admin, id)).rejects.toMatchObject({
      code: 'CONFLICT',
    });

    // Rejection keeps the text and the reason for the author alone.
    const second = await premoderation.submit(author, draft);
    await premoderation.revise(author, second, 'better reply');
    await expect(
      premoderation.reject(keeper, second, ' '),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await premoderation.reject(keeper, second, 'off topic');
    await expect(
      premoderation.mine(author, { topicId: topic.id }),
    ).resolves.toMatchObject([
      {
        status: 'REJECTED',
        rejectionReason: 'off topic',
        documentJson: 'better reply',
      },
    ]);
    await expect(
      premoderation.revise(author, second, 'again'),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(replies()).resolves.toBe(2);
    await expect(premoderation.withdraw(keeper, second)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await premoderation.withdraw(author, second);

    // A failed publication leaves the post waiting.
    const third = await premoderation.submit(author, draft);
    await moderation.archiveTopic(admin, topic.id);
    await expect(premoderation.approve(keeper, third)).rejects.toBeDefined();
    await expect(
      fixture.prisma.forumSubmission.findUniqueOrThrow({
        where: { id: third },
      }),
    ).resolves.toMatchObject({ status: 'PENDING' });

    // Newcomers wait only until they have enough published posts.
    await premoderation.setSetting(admin, forumId, 'NEWCOMERS', 1);
    await rested(author);
    await expect(open(author, forumId, 'No longer new')).resolves.toBeDefined();
    const newcomer = await user();
    await expect(open(newcomer, forumId, 'First words')).rejects.toMatchObject({
      message: 'Posts in this forum wait for approval.',
    });
    await premoderation.setSetting(admin, forumId, 'OFF', 5);
    await expect(open(newcomer, forumId, 'Free')).resolves.toBeDefined();
  });

  it('keeps unlisted sections out of lists`,
  ],
]);
