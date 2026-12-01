// One-off edit: forum post bookmarks (API). Run from the repository root.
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
const header = (file, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/${file}
 *
 * 🎯 Purpose:
${purpose}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;
const created = new Map();

edit("prisma/schema.prisma", [
  [
    `  reports     ForumPostReport[]

  @@unique([topicId, number])`,
    `  reports     ForumPostReport[]
  bookmarks   ForumPostBookmark[]

  @@unique([topicId, number])`,
  ],
  [
    `  forumPostReports        ForumPostReport[]            @relation("ForumPostReporter")
`,
    `  forumPostReports        ForumPostReport[]            @relation("ForumPostReporter")
  forumPostBookmarks      ForumPostBookmark[]
`,
  ],
  [
    `enum ForumPremoderationMode {`,
    `/// A member's private saved post.
model ForumPostBookmark {
  userId    String
  postId    String
  createdAt DateTime @default(now())

  user User      @relation(fields: [userId], references: [id], onDelete: Cascade)
  post ForumPost @relation(fields: [postId], references: [id], onDelete: Cascade)

  @@id([userId, postId])
  @@index([userId, createdAt])
  @@index([postId])
  @@map("forum_post_bookmarks")
}

enum ForumPremoderationMode {`,
  ],
]);

const migration = base + "prisma/migrations/20261201090000_add_forum_bookmarks";
created.set(
  migration + "/migration.sql",
  `CREATE TABLE "forum_post_bookmarks" (
  "userId" TEXT NOT NULL,
  "postId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "forum_post_bookmarks_pkey" PRIMARY KEY ("userId", "postId")
);

CREATE INDEX "forum_post_bookmarks_userId_createdAt_idx"
  ON "forum_post_bookmarks"("userId", "createdAt");
CREATE INDEX "forum_post_bookmarks_postId_idx"
  ON "forum_post_bookmarks"("postId");

ALTER TABLE "forum_post_bookmarks"
  ADD CONSTRAINT "forum_post_bookmarks_userId_fkey"
  FOREIGN KEY ("userId") REFERENCES "users"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "forum_post_bookmarks"
  ADD CONSTRAINT "forum_post_bookmarks_postId_fkey"
  FOREIGN KEY ("postId") REFERENCES "forum_posts"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
`,
);

const service = forum + "infrastructure/prisma-forum-bookmarks.ts";
created.set(
  base + service,
  header(
    service,
    ` * Private bookmarks of forum posts: saving, removing and the member's list.
 *
 * ⚠️ Important:
 * A saved post is listed only while the member may still read it. The excerpt
 * is left out for hidden blocks and for text hidden by reports.`,
  ) +
    `import { Inject, Injectable } from '@nestjs/common';

import { PrismaService } from '@api/core/database';

import {
  FORUM_VIEWER_FACTS,
  type ForumViewerFactsReader,
} from '../contracts/forum-viewer-facts.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import type { ForumViewerFacts } from '../domain/types/forum-structure.type';
import { ForumTopicsService } from './prisma-forum-topics';

export const BOOKMARKS_PER_MEMBER = 500;
const EXCERPT_LENGTH = 200;

export type ForumBookmarkView = {
  postId: string;
  postNumber: number;
  topicId: string;
  topicTitle: string;
  forumTitle: string;
  authorId: string;
  /** Null when the list must not repeat the text. */
  excerpt: string | null;
  savedAt: Date;
};

@Injectable()
export class ForumBookmarksService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(FORUM_VIEWER_FACTS)
    private readonly viewers: ForumViewerFactsReader,
    private readonly topics: ForumTopicsService,
  ) {}

  /** Idempotent; returns whether the post is saved afterwards. */
  async set(actorId: string, postId: string, saved: boolean) {
    const viewer = await this.viewer(actorId);
    if (!saved) {
      // Removing needs no access: the member only forgets their own mark.
      await this.prisma.forumPostBookmark.deleteMany({
        where: { userId: actorId, postId },
      });
      return false;
    }
    const post = await this.prisma.forumPost.findUnique({
      where: { id: postId },
      select: { topicId: true, state: true },
    });
    if (!post) this.notFound();
    await this.topics.visibleTopic(post.topicId, viewer);
    if (post.state !== 'VISIBLE') this.notFound();
    await this.prisma.$transaction(async (tx) => {
      // Serialises one member's saves, so the limit holds.
      await tx.$queryRaw\`SELECT "id" FROM "users" WHERE "id" = \${actorId} FOR UPDATE\`;
      const others = await tx.forumPostBookmark.count({
        where: { userId: actorId, postId: { not: postId } },
      });
      if (others >= BOOKMARKS_PER_MEMBER) {
        throw new ForumCommandError(
          'CONFLICT',
          \`At most \${BOOKMARKS_PER_MEMBER} posts can be saved.\`,
        );
      }
      await tx.forumPostBookmark.createMany({
        data: [{ userId: actorId, postId }],
        skipDuplicates: true,
      });
    });
    return true;
  }

  /** Newest first. */
  async list(
    actorId: string,
    page: number,
    limit: number,
  ): Promise<{ total: number; items: ForumBookmarkView[] }> {
    const viewer = await this.viewer(actorId);
    const rows = await this.prisma.forumPostBookmark.findMany({
      where: {
        userId: actorId,
        post: { state: 'VISIBLE', topic: { state: { not: 'TRASHED' } } },
      },
      orderBy: [{ createdAt: 'desc' }, { postId: 'asc' }],
      take: BOOKMARKS_PER_MEMBER,
      select: {
        createdAt: true,
        post: {
          select: {
            id: true,
            number: true,
            topicId: true,
            authorId: true,
            plainText: true,
            document: true,
            autoHiddenAt: true,
            topic: {
              select: { title: true, forum: { select: { title: true } } },
            },
          },
        },
      },
    });
    const readable = new Map<string, boolean>();
    for (const { post } of rows) {
      if (!readable.has(post.topicId)) {
        readable.set(post.topicId, await this.reads(viewer, post.topicId));
      }
    }
    const visible = rows.filter(({ post }) => readable.get(post.topicId));
    const start = (Math.max(1, page) - 1) * limit;
    return {
      total: visible.length,
      items: visible.slice(start, start + limit).map(({ createdAt, post }) => ({
        postId: post.id,
        postNumber: post.number,
        topicId: post.topicId,
        topicTitle: post.topic.title,
        forumTitle: post.topic.forum.title,
        authorId: post.authorId,
        excerpt:
          post.autoHiddenAt !== null || isGatedText(post.document)
            ? null
            : post.plainText
                .replace(/\\s+/g, ' ')
                .trim()
                .slice(0, EXCERPT_LENGTH),
        savedAt: createdAt,
      })),
    };
  }

  private async reads(
    viewer: ForumViewerFacts,
    topicId: string,
  ): Promise<boolean> {
    try {
      await this.topics.visibleTopic(topicId, viewer);
      return true;
    } catch (error) {
      if (error instanceof ForumCommandError) return false;
      throw error;
    }
  }

  private async viewer(actorId: string): Promise<ForumViewerFacts> {
    const viewer = await this.viewers.read(actorId, new Date());
    if (viewer.subjectId === null) {
      throw new ForumCommandError('ACCESS_DENIED', 'Sign in first.');
    }
    return viewer;
  }

  private notFound(): never {
    throw new ForumCommandError('NOT_FOUND', 'Post was not found.');
  }
}

/** Hidden blocks and files with conditions must not leak into the list. */
function isGatedText(document: unknown): boolean {
  const json = JSON.stringify(document);
  return json.includes('"contentGate"') || json.includes('"gateId"');
}
`,
);

const resolver = forum + "presentation/forum-bookmarks.resolver.ts";
created.set(
  base + resolver,
  header(resolver, ` * GraphQL of the member's private forum bookmarks.`) +
    `import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  NotFoundException,
  UseGuards,
} from '@nestjs/common';
import {
  Args,
  Field,
  GraphQLISODateTime,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import {
  FORUM_MEMBER_CARDS,
  type ForumMemberCardReader,
} from '../contracts/forum-member-cards.contract';
import { ForumCommandError } from '../domain/errors/forum-command.error';
import { ForumBookmarksService } from '../infrastructure/prisma-forum-bookmarks';
import { ForumMemberModel } from './forum-read-models.resolver';

@ObjectType('ForumBookmark')
class BookmarkedPostModel {
  @Field(() => ID) postId!: string;
  @Field(() => Int) postNumber!: number;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field() forumTitle!: string;
  @Field(() => ForumMemberModel, { nullable: true })
  author!: ForumMemberModel | null;
  @Field(() => String, {
    nullable: true,
    description: 'Null for hidden blocks and text hidden by reports.',
  })
  excerpt!: string | null;
  @Field(() => GraphQLISODateTime) savedAt!: Date;
}

@ObjectType('ForumBookmarkPage')
class BookmarkedPostPageModel {
  @Field(() => Int) total!: number;
  @Field(() => [BookmarkedPostModel]) items!: BookmarkedPostModel[];
}

const MAX_PAGE = 50;

@Resolver()
@UseGuards(JwtAuthGuard)
export class ForumBookmarksResolver {
  constructor(
    private readonly bookmarks: ForumBookmarksService,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  @Mutation(() => Boolean, {
    description: 'Returns whether the post is saved afterwards.',
  })
  setForumPostBookmark(
    @AuthUser() actor: AuthenticatedUser,
    @Args('postId', { type: () => ID }) postId: string,
    @Args('saved') saved: boolean,
  ) {
    return this.execute(this.bookmarks.set(actor.id, postId, saved));
  }

  @Query(() => BookmarkedPostPageModel)
  async myForumBookmarks(
    @AuthUser() actor: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
    @Args('limit', { type: () => Int, defaultValue: 20 }) limit: number,
  ) {
    const result = await this.execute(
      this.bookmarks.list(
        actor.id,
        page,
        Math.min(MAX_PAGE, Math.max(1, limit)),
      ),
    );
    const cards = new Map(
      (
        await this.members.cards([
          ...new Set(result.items.map((item) => item.authorId)),
        ])
      ).map((card) => [card.id, card]),
    );
    return {
      total: result.total,
      items: result.items.map(({ authorId, ...item }) => ({
        ...item,
        author: cards.get(authorId) ?? null,
      })),
    };
  }

  private async execute<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch (error) {
      if (!(error instanceof ForumCommandError)) throw error;
      switch (error.code) {
        case 'ACCESS_DENIED':
          throw new ForbiddenException(error.message);
        case 'NOT_FOUND':
          throw new NotFoundException(error.message);
        case 'CONFLICT':
          throw new ConflictException(error.message);
        default:
          throw new BadRequestException(error.message);
      }
    }
  }
}
`,
);

edit(forum + "forum.module.ts", [
  [
    `import { ForumPostNetworkService }`,
    `import { ForumBookmarksService } from './infrastructure/prisma-forum-bookmarks';
import { ForumBookmarksResolver } from './presentation/forum-bookmarks.resolver';
import { ForumPostNetworkService }`,
  ],
  [
    `    ForumPostNetworkService,
    ForumPostNetworkResolver,`,
    `    ForumBookmarksService,
    ForumBookmarksResolver,
    ForumPostNetworkService,
    ForumPostNetworkResolver,`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-read-models.ts", [
  [
    `  /**
   * Visible posts per author`,
    `  /** Which of the posts the viewer has saved. */
  async viewerBookmarks(
    viewerId: string,
    postIds: readonly string[],
  ): Promise<Set<string>> {
    if (postIds.length === 0) return new Set();
    const rows = await this.prisma.forumPostBookmark.findMany({
      where: { userId: viewerId, postId: { in: [...postIds] } },
      select: { postId: true },
    });
    return new Set(rows.map((row) => row.postId));
  }

  /**
   * Visible posts per author`,
  ],
]);

edit(forum + "presentation/forum-read-models.resolver.ts", [
  [
    `  votes: DataLoader<string, number | null>;
`,
    `  votes: DataLoader<string, number | null>;
  bookmarks: DataLoader<string, boolean>;
`,
  ],
  [
    `        stats: new DataLoader(`,
    `        bookmarks: new DataLoader(async (postIds) => {
          if (!viewerId) return postIds.map(() => false);
          const saved = await this.reads.viewerBookmarks(viewerId, postIds);
          return postIds.map((id) => saved.has(id));
        }),
        stats: new DataLoader(`,
  ],
  [
    `  @ResolveField(() => ForumMemberModel, {
    nullable: true,
    description: 'Who made the latest edit; null when never edited.',
  })
  lastEditor(`,
    `  @ResolveField(() => Boolean, {
    description: 'The signed-in viewer saved this post.',
  })
  viewerBookmarked(
    @Parent() post: ForumPostModel,
    @Context() ctx: RequestContext,
  ) {
    return this.loaders.for(ctx).bookmarks.load(post.id);
  }

  @ResolveField(() => ForumMemberModel, {
    nullable: true,
    description: 'Who made the latest edit; null when never edited.',
  })
  lastEditor(`,
  ],
]);

edit("test/forum-admin-settings.e2e-spec.ts", [
  [
    `import { ForumCurationService }`,
    `import { ForumBookmarksService } from '@api/modules/forum/infrastructure/prisma-forum-bookmarks';
import { ForumCurationService }`,
  ],
  [
    `  it('hides a post once enough established members report it'`,
    `  it('keeps private bookmarks of posts the member may still read', async () => {
    const { admin, forumId } = await section();
    const bookmarks = new ForumBookmarksService(
      fixture.prisma,
      {
        read: (subjectId: string | null) =>
          Promise.resolve({
            subjectId,
            accessRole: 'MEMBER' as const,
            audienceKeys: [],
            seesAllCategories: false,
            moderatesAllCategories: false,
            canAssignModerators: false,
            canPurgeContent: false,
            ...(subjectId ? facts.get(subjectId) : {}),
          }),
      },
      topics,
    );
    const reader = await user();
    const topic = await open(admin, forumId, 'Worth saving');
    const { id: postId } = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: topic.id },
      select: { id: true },
    });

    await expect(bookmarks.set(reader, postId, true)).resolves.toBe(true);
    await expect(bookmarks.set(reader, postId, true)).resolves.toBe(true);
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      total: 1,
      items: [{ postId, topicTitle: 'Worth saving' }],
    });
    await expect(bookmarks.list(admin, 1, 20)).resolves.toMatchObject({
      total: 0,
    });

    // Text hidden by reports is not repeated in the list.
    await fixture.prisma.forumPost.update({
      where: { id: postId },
      data: { autoHiddenAt: new Date() },
    });
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      items: [{ excerpt: null }],
    });

    // A topic in the trash leaves the list; the mark can still be removed.
    await moderation.trashTopic(admin, topic.id, 'cleanup');
    await expect(bookmarks.list(reader, 1, 20)).resolves.toMatchObject({
      total: 0,
    });
    await expect(bookmarks.set(reader, postId, true)).rejects.toMatchObject({
      code: 'NOT_FOUND',
    });
    await expect(bookmarks.set(reader, postId, false)).resolves.toBe(false);
    await expect(
      fixture.prisma.forumPostBookmark.count({ where: { userId: reader } }),
    ).resolves.toBe(0);
  });

  it('hides a post once enough established members report it'`,
  ],
]);

for (const [path, text] of pending) writeFileSync(path, text);
mkdirSync(migration, { recursive: true });
for (const [path, text] of created) writeFileSync(path, text);
console.log(pending.size, "edited,", created.size, "created");
