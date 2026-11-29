import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { sub } from "../forum-feedback/sub.mjs";

const api = "apps/api/src";
const put = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};
const header = (module, file, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: ${module}
 * 📄 File: ${file}
 *
 * 🎯 Purpose:
${purpose.map((line) => ` * ${line}`).join("\n")}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;
const make = (module, file, purpose, body) =>
  put(file, header(module, file, purpose) + body);

// ---- schema + migration ----
const schema = "apps/api/prisma/schema.prisma";
sub(schema, `model UserPrivacySettings {`, `/// A member's mention inbox (first slice of the Phase 15 notification inbox).
model MentionNotification {
  id          String    @id @default(uuid())
  recipientId String
  actorId     String
  /// Kind and ID of the place that mentions the member, e.g. ForumPost.
  sourceType  String
  sourceId    String
  createdAt   DateTime  @default(now())
  readAt      DateTime?
  /// Set while the source no longer mentions the member.
  retractedAt DateTime?

  recipient User @relation("MentionNotificationRecipient", fields: [recipientId], references: [id], onDelete: Cascade)
  actor     User @relation("MentionNotificationActor", fields: [actorId], references: [id], onDelete: Cascade)

  @@unique([recipientId, sourceType, sourceId])
  @@index([recipientId, retractedAt, createdAt])
  @@index([sourceType, sourceId])
  @@map("mention_notifications")
}

model UserPrivacySettings {`);
sub(schema, `@relation("MentionRecipient")`, `@relation("MentionRecipient")
  mentionNotifications      MentionNotification[]       @relation("MentionNotificationRecipient")
  sentMentionNotifications  MentionNotification[]       @relation("MentionNotificationActor")`);
put("apps/api/prisma/migrations/20261128050000_add_mention_notifications/migration.sql", `-- Mention inbox (owner 2026-11-28: mentions only).
CREATE TABLE "mention_notifications" (
  "id" TEXT NOT NULL,
  "recipientId" TEXT NOT NULL,
  "actorId" TEXT NOT NULL,
  "sourceType" TEXT NOT NULL,
  "sourceId" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "readAt" TIMESTAMP(3),
  "retractedAt" TIMESTAMP(3),
  CONSTRAINT "mention_notifications_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mention_notifications_recipientId_sourceType_sourceId_key"
  ON "mention_notifications"("recipientId", "sourceType", "sourceId");
CREATE INDEX "mention_notifications_recipientId_retractedAt_createdAt_idx"
  ON "mention_notifications"("recipientId", "retractedAt", "createdAt");
CREATE INDEX "mention_notifications_sourceType_sourceId_idx"
  ON "mention_notifications"("sourceType", "sourceId");

ALTER TABLE "mention_notifications"
  ADD CONSTRAINT "mention_notifications_recipientId_fkey"
  FOREIGN KEY ("recipientId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "mention_notifications"
  ADD CONSTRAINT "mention_notifications_actorId_fkey"
  FOREIGN KEY ("actorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
`);

// ---- notifications module ----
const notifications = `${api}/modules/notifications`;
make("Notifications", `${notifications}/contracts/mention-inbox.contract.ts`, [
  "The Notifications-owned boundary for mention notifications: producers",
  "report who a source mentions, readers get one member's inbox.",
], `import type { TransactionClient } from '@api/core/database';

export type MentionSource = Readonly<{ sourceType: string; sourceId: string }>;

export type MentionInboxEntry = Readonly<{
  id: string;
  actorId: string;
  sourceType: string;
  sourceId: string;
  createdAt: Date;
  readAt: Date | null;
}>;

export interface MentionInbox {
  /**
   * Makes the source mention exactly \`recipientIds\`, inside the producer's
   * transaction. A member is notified once per source: a mention removed by
   * an edit is hidden, and comes back with its old read state.
   */
  sync(
    transaction: TransactionClient,
    source: MentionSource & {
      actorId: string;
      recipientIds: readonly string[];
    },
  ): Promise<void>;
  /** Newest first, without hidden mentions. */
  latest(recipientId: string, limit: number): Promise<MentionInboxEntry[]>;
  /** Marks the member's own entries; other IDs are ignored. */
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const MENTION_INBOX = Symbol('MENTION_INBOX');
`);
make("Notifications", `${notifications}/infrastructure/prisma-mention-inbox.ts`, [
  "Persists the mention inbox and honours the in-app MENTIONS preference.",
], `import { Injectable } from '@nestjs/common';
import { PrismaService, type TransactionClient } from '@api/core/database';
import type {
  MentionInbox,
  MentionInboxEntry,
  MentionSource,
} from '../contracts/mention-inbox.contract';

@Injectable()
export class PrismaMentionInbox implements MentionInbox {
  constructor(private readonly prisma: PrismaService) {}

  async sync(
    tx: TransactionClient,
    input: MentionSource & {
      actorId: string;
      recipientIds: readonly string[];
    },
  ): Promise<void> {
    const source = {
      sourceType: input.sourceType,
      sourceId: input.sourceId,
    };
    const wanted = [...new Set(input.recipientIds)].filter(
      (id) => id !== input.actorId,
    );
    await tx.mentionNotification.updateMany({
      where: { ...source, retractedAt: null, recipientId: { notIn: wanted } },
      data: { retractedAt: new Date() },
    });
    if (wanted.length === 0) return;
    await tx.mentionNotification.updateMany({
      where: { ...source, recipientId: { in: wanted } },
      data: { retractedAt: null },
    });
    // No preference row means the defaults, which include mentions.
    const optedOut = await tx.userNotificationPreferences.findMany({
      where: {
        userId: { in: wanted },
        NOT: { inAppCategories: { has: 'MENTIONS' } },
      },
      select: { userId: true },
    });
    const muted = new Set(optedOut.map(({ userId }) => userId));
    await tx.mentionNotification.createMany({
      data: wanted
        .filter((id) => !muted.has(id))
        .map((recipientId) => ({
          ...source,
          recipientId,
          actorId: input.actorId,
        })),
      skipDuplicates: true,
    });
  }

  latest(recipientId: string, limit: number): Promise<MentionInboxEntry[]> {
    return this.prisma.mentionNotification.findMany({
      where: { recipientId, retractedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
      select: {
        id: true,
        actorId: true,
        sourceType: true,
        sourceId: true,
        createdAt: true,
        readAt: true,
      },
    });
  }

  async markRead(recipientId: string, ids: readonly string[]): Promise<void> {
    if (ids.length === 0) return;
    await this.prisma.mentionNotification.updateMany({
      where: { recipientId, id: { in: [...ids] }, readAt: null },
      data: { readAt: new Date() },
    });
  }
}
`);
make("Notifications", `${notifications}/mention-inbox.module.ts`, [
  "Publishes MENTION_INBOX without exposing the preference providers.",
], `import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { MENTION_INBOX } from './contracts/mention-inbox.contract';
import { PrismaMentionInbox } from './infrastructure/prisma-mention-inbox';

@Module({
  imports: [PrismaModule],
  providers: [{ provide: MENTION_INBOX, useClass: PrismaMentionInbox }],
  exports: [MENTION_INBOX],
})
export class MentionInboxModule {}
`);
make("Notifications", `${notifications}/index.ts`, [
  "Public surface of the Notifications module.",
], `export { MentionInboxModule } from './mention-inbox.module';
export {
  MENTION_INBOX,
  type MentionInbox,
  type MentionInboxEntry,
  type MentionSource,
} from './contracts/mention-inbox.contract';
`);
sub(`${notifications}/README.md`, `## Future Phase 15 boundary`, `## Mention inbox

The first slice of the inbox (owner decision, 2026-11-28: mentions only).
Producers never touch the table: they report through \`MENTION_INBOX.sync\`
inside their own transaction, which keeps the post and its notifications
atomic without a running consumer. The in-app \`MENTIONS\` preference is
applied there. Whether the reader may still see the source is decided at read
time by root composition, so an entry never reveals a hidden post. Forum
posts are the only producer so far.

## Future Phase 15 boundary`);

// ---- forum: extraction, port, post links ----
const forum = `${api}/modules/forum`;
make("Forum (Community Hub)", `${forum}/domain/forum-mention.rules.ts`, [
  "Which members a post mentions.",
  "",
  "⚠️ Important:",
  "Quotes repeat other people's words, and hidden blocks may be closed to the",
  "mentioned member, so mentions inside either never notify.",
], `export const FORUM_MAX_MENTIONS = 20;

const SILENT_NODES = new Set(['blockquote', 'contentGate']);
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function mentionedMemberIds(document: unknown): string[] {
  const found = new Set<string>();
  const visit = (value: unknown): void => {
    if (!value || typeof value !== 'object') return;
    const node = value as {
      type?: unknown;
      attrs?: { userId?: unknown };
      content?: unknown;
    };
    if (typeof node.type === 'string') {
      if (SILENT_NODES.has(node.type)) return;
      const id = node.attrs?.userId;
      if (node.type === 'mention' && typeof id === 'string' && UUID.test(id)) {
        found.add(id.toLowerCase());
      }
    }
    if (Array.isArray(node.content)) node.content.forEach(visit);
    else visit(node.content);
  };
  visit(document);
  return [...found].slice(0, FORUM_MAX_MENTIONS);
}
`);
make("Forum (Community Hub)", `${forum}/domain/forum-mention.rules.spec.ts`, [
  "Verifies which mentions of a post notify.",
], `import { mentionedMemberIds } from './forum-mention.rules';

const id = (n: number) =>
  \`00000000-0000-4000-8000-\${String(n).padStart(12, '0')}\`;
const mention = (n: number) => ({
  type: 'mention',
  attrs: { userId: id(n), username: 'u' + n },
});
const doc = (...content: unknown[]) => ({
  version: 1,
  content: { type: 'doc', content },
});

describe('mentionedMemberIds', () => {
  it('collects every mentioned member once', () => {
    expect(
      mentionedMemberIds(
        doc({ type: 'paragraph', content: [mention(1), mention(1), mention(2)] }),
      ),
    ).toEqual([id(1), id(2)]);
  });

  it('ignores quotes, hidden blocks and broken IDs', () => {
    expect(
      mentionedMemberIds(
        doc(
          { type: 'blockquote', content: [mention(1)] },
          { type: 'contentGate', content: [mention(2)] },
          { type: 'mention', attrs: { userId: 'nobody' } },
        ),
      ),
    ).toEqual([]);
  });

  it('notifies at most twenty members per post', () => {
    const many = Array.from({ length: 25 }, (_, index) => mention(index + 1));
    expect(
      mentionedMemberIds(doc({ type: 'paragraph', content: many })),
    ).toHaveLength(20);
  });
});
`);
make("Forum (Community Hub)", `${forum}/infrastructure/forum-mentions.port.ts`, [
  "Forum's consumer-owned port for mention notifications, bound in root",
  "composition. Called inside Forum's own write transactions.",
], `import type { TransactionClient } from '@api/core/database';

export interface ForumMentions {
  /** The post now mentions exactly these members (before eligibility). */
  sync(
    transaction: TransactionClient,
    postId: string,
    actorId: string,
    memberIds: readonly string[],
  ): Promise<void>;
}

export const FORUM_MENTIONS = Symbol('FORUM_MENTIONS');
`);
sub(`${forum}/infrastructure.ts`, `export {
  FORUM_POST_MEDIA,`, `export {
  FORUM_MENTIONS,
  type ForumMentions,
} from './infrastructure/forum-mentions.port';
export {
  FORUM_POST_MEDIA,`);

const topics = `${forum}/infrastructure/prisma-forum-topics.ts`;
sub(topics, `    private readonly media?: ForumPostMedia,
  ) {}`, `    private readonly media?: ForumPostMedia,
    // Optional: without Notifications wiring, mentions notify nobody.
    @Optional()
    @Inject(FORUM_MENTIONS)
    private readonly mentions?: ForumMentions,
  ) {}`);
sub(topics, `      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.record(tx, actorId, 'ForumTopic',`, `      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.syncMentions(tx, postId, actorId, content.document);
      await this.record(tx, actorId, 'ForumTopic',`);
sub(topics, `      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.record(tx, actorId, 'ForumPost',`, `      await this.syncMedia(tx, postId, actorId, mediaIds);
      await this.syncMentions(tx, postId, actorId, content.document);
      await this.record(tx, actorId, 'ForumPost',`);
sub(topics, `      await this.syncMedia(tx, post.id, actorId, mediaIds, true);
`, `      await this.syncMedia(tx, post.id, actorId, mediaIds, true);
      await this.syncMentions(tx, post.id, actorId, content.document);
`);
sub(topics, `  private content(
    documentJson: string,`, `  private async syncMentions(
    tx: TransactionClient,
    postId: string,
    actorId: string,
    document: unknown,
  ): Promise<void> {
    await this.mentions?.sync(
      tx,
      postId,
      actorId,
      mentionedMemberIds(document),
    );
  }

  private content(
    documentJson: string,`);
sub(topics, `@Injectable()
export class ForumTopicsService`, `@Injectable()
export class ForumTopicsService`);
sub(topics, `import { `, `import { mentionedMemberIds } from '../domain/forum-mention.rules';
import { FORUM_MENTIONS, type ForumMentions } from './forum-mentions.port';
import { `);

make("Forum (Community Hub)", `${forum}/contracts/forum-post-links.contract.ts`, [
  "Where a post is: its topic, the topic title and the post number.",
  "",
  "⚠️ Important:",
  "Says nothing about viewer access — pair with FORUM_SUBJECT_VISIBILITY.",
], `export type ForumPostLink = Readonly<{
  topicId: string;
  topicTitle: string;
  number: number;
}>;

export interface ForumPostLinksReader {
  links(
    postIds: readonly string[],
  ): Promise<ReadonlyMap<string, ForumPostLink>>;
}

export const FORUM_POST_LINKS = Symbol('FORUM_POST_LINKS');
`);
make("Forum (Community Hub)", `${forum}/infrastructure/prisma-forum-post-links.ts`, [
  "Topic and number of forum posts (FORUM_POST_LINKS).",
], `import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type {
  ForumPostLink,
  ForumPostLinksReader,
} from '../contracts/forum-post-links.contract';

@Injectable()
export class PrismaForumPostLinks implements ForumPostLinksReader {
  constructor(private readonly prisma: PrismaService) {}

  async links(
    postIds: readonly string[],
  ): Promise<ReadonlyMap<string, ForumPostLink>> {
    if (postIds.length === 0) return new Map();
    const rows = await this.prisma.forumPost.findMany({
      where: { id: { in: [...postIds] } },
      select: {
        id: true,
        number: true,
        topic: { select: { id: true, title: true } },
      },
    });
    return new Map(
      rows.map((row) => [
        row.id,
        {
          topicId: row.topic.id,
          topicTitle: row.topic.title,
          number: row.number,
        },
      ]),
    );
  }
}
`);
const facts = `${forum}/forum-facts.module.ts`;
sub(facts, `    { provide: FORUM_POST_FACTS, useClass: PrismaForumPostFacts },
  ],`, `    { provide: FORUM_POST_FACTS, useClass: PrismaForumPostFacts },
    { provide: FORUM_POST_LINKS, useClass: PrismaForumPostLinks },
  ],`);
sub(facts, `    FORUM_POST_FACTS,
    FORUM_SUBJECT_VISIBILITY,`, `    FORUM_POST_FACTS,
    FORUM_POST_LINKS,
    FORUM_SUBJECT_VISIBILITY,`);
sub(facts, `@Module({`, `import { FORUM_POST_LINKS } from './contracts/forum-post-links.contract';
import { PrismaForumPostLinks } from './infrastructure/prisma-forum-post-links';

@Module({`);
sub(`${forum}/index.ts`, `export { ForumFactsModule } from './forum-facts.module';`, `export { ForumFactsModule } from './forum-facts.module';
export {
  FORUM_POST_LINKS,
  type ForumPostLink,
  type ForumPostLinksReader,
} from './contracts/forum-post-links.contract';`);

// ---- root composition ----
const composition = `${api}/composition/mention-notifications`;
make("Mention Notifications Composition", `${composition}/infrastructure/forum-mentions.adapter.ts`, [
  "Binds FORUM_MENTIONS: only active accounts without a block between them",
  "and the author reach the mention inbox.",
], `import { Inject, Injectable } from '@nestjs/common';
import type { TransactionClient } from '@api/core/database';
import {
  AUTH_ACCOUNT_EVIDENCE,
  type AuthAccountEvidenceReader,
} from '@api/modules/auth';
import {
  USER_BLOCK_DECISIONS,
  type UserBlockDecisionReader,
} from '@api/modules/users';
import {
  MENTION_INBOX,
  type MentionInbox,
} from '@api/modules/notifications';
import type { ForumMentions } from '@api/modules/forum/infrastructure';

@Injectable()
export class ForumMentionsAdapter implements ForumMentions {
  constructor(
    @Inject(AUTH_ACCOUNT_EVIDENCE)
    private readonly accounts: AuthAccountEvidenceReader,
    @Inject(USER_BLOCK_DECISIONS)
    private readonly blocks: UserBlockDecisionReader,
    @Inject(MENTION_INBOX) private readonly inbox: MentionInbox,
  ) {}

  async sync(
    transaction: TransactionClient,
    postId: string,
    actorId: string,
    memberIds: readonly string[],
  ): Promise<void> {
    const eligible = await Promise.all(
      memberIds.map(async (id) => {
        if (id === actorId) return null;
        const account = await this.accounts.find(id);
        if (!account?.active) return null;
        return (await this.blocks.isBlocked(actorId, id)) ? null : id;
      }),
    );
    await this.inbox.sync(transaction, {
      sourceType: 'ForumPost',
      sourceId: postId,
      actorId,
      recipientIds: eligible.filter((id): id is string => id !== null),
    });
  }
}
`);
make("Mention Notifications Composition", `${composition}/mention-feed.service.ts`, [
  "A member's mention list as they may see it now.",
  "",
  "⚠️ Important:",
  "Visibility is read at request time: mentions in posts that were hidden or",
  "moved out of the member's reach leave both the list and the unread count.",
  "Only the newest MENTION_FEED_WINDOW entries are considered.",
], `import { Inject, Injectable } from '@nestjs/common';
import {
  MENTION_INBOX,
  type MentionInbox,
  type MentionInboxEntry,
} from '@api/modules/notifications';
import {
  FORUM_MEMBER_CARDS,
  FORUM_POST_LINKS,
  FORUM_SUBJECT_VISIBILITY,
  type ForumMemberCard,
  type ForumMemberCardReader,
  type ForumPostLinksReader,
  type ForumSubjectVisibility,
} from '@api/modules/forum';

export const MENTION_FEED_WINDOW = 200;
export const MENTION_PAGE_SIZE = 20;

export type MentionFeedItem = Readonly<{
  id: string;
  postId: string;
  topicId: string;
  topicTitle: string;
  postNumber: number;
  createdAt: Date;
  readAt: Date | null;
  actor: ForumMemberCard | null;
}>;

@Injectable()
export class MentionFeedService {
  constructor(
    @Inject(MENTION_INBOX) private readonly inbox: MentionInbox,
    @Inject(FORUM_SUBJECT_VISIBILITY)
    private readonly visibility: ForumSubjectVisibility,
    @Inject(FORUM_POST_LINKS) private readonly posts: ForumPostLinksReader,
    @Inject(FORUM_MEMBER_CARDS)
    private readonly members: ForumMemberCardReader,
  ) {}

  async page(viewerId: string, page: number) {
    const visible = await this.visible(viewerId);
    const totalPages = Math.max(
      1,
      Math.ceil(visible.length / MENTION_PAGE_SIZE),
    );
    const current = Math.min(totalPages, Math.max(1, Math.trunc(page) || 1));
    const rows = visible.slice(
      (current - 1) * MENTION_PAGE_SIZE,
      current * MENTION_PAGE_SIZE,
    );
    const [links, cards] = await Promise.all([
      this.posts.links(rows.map((row) => row.sourceId)),
      this.members.cards([...new Set(rows.map((row) => row.actorId))]),
    ]);
    const actors = new Map(cards.map((card) => [card.id, card]));
    return {
      items: rows.flatMap((row): MentionFeedItem[] => {
        const link = links.get(row.sourceId);
        return link
          ? [
              {
                id: row.id,
                postId: row.sourceId,
                topicId: link.topicId,
                topicTitle: link.topicTitle,
                postNumber: link.number,
                createdAt: row.createdAt,
                readAt: row.readAt,
                actor: actors.get(row.actorId) ?? null,
              },
            ]
          : [];
      }),
      total: visible.length,
      unread: visible.filter((row) => !row.readAt).length,
      page: current,
      totalPages,
    };
  }

  async unreadCount(viewerId: string): Promise<number> {
    return (await this.visible(viewerId)).filter((row) => !row.readAt).length;
  }

  async markRead(viewerId: string, id: string): Promise<number> {
    await this.inbox.markRead(viewerId, [id]);
    return this.unreadCount(viewerId);
  }

  async markAllRead(viewerId: string): Promise<number> {
    const visible = await this.visible(viewerId);
    await this.inbox.markRead(
      viewerId,
      visible.filter((row) => !row.readAt).map((row) => row.id),
    );
    return 0;
  }

  private async visible(viewerId: string): Promise<MentionInboxEntry[]> {
    const rows = (
      await this.inbox.latest(viewerId, MENTION_FEED_WINDOW)
    ).filter((row) => row.sourceType === 'ForumPost');
    if (rows.length === 0) return [];
    const allowed = await this.visibility.visibleSubjects(
      viewerId,
      rows.map((row) => ({
        subjectType: 'ForumPost' as const,
        subjectId: row.sourceId,
      })),
    );
    return rows.filter((row) => allowed.has('ForumPost:' + row.sourceId));
  }
}
`);
make("Mention Notifications Composition", `${composition}/mention-feed.resolver.ts`, [
  "GraphQL transport of the signed-in member's own mention list.",
], `import { UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  ID,
  Int,
  Mutation,
  ObjectType,
  Query,
  Resolver,
} from '@nestjs/graphql';
import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';
import { MentionFeedService } from './mention-feed.service';

@ObjectType('MentionActor')
class MentionActorModel {
  @Field(() => ID) id!: string;
  @Field() username!: string;
  @Field(() => String, { nullable: true }) displayName!: string | null;
  @Field(() => String, { nullable: true }) avatarUrl!: string | null;
}

@ObjectType('MentionNotification')
class MentionNotificationModel {
  @Field(() => ID) id!: string;
  @Field(() => ID) postId!: string;
  @Field(() => ID) topicId!: string;
  @Field() topicTitle!: string;
  @Field(() => Int) postNumber!: number;
  @Field() createdAt!: Date;
  @Field(() => Date, { nullable: true }) readAt!: Date | null;
  @Field(() => MentionActorModel, { nullable: true })
  actor!: MentionActorModel | null;
}

@ObjectType('MentionNotificationPage')
class MentionNotificationPageModel {
  @Field(() => [MentionNotificationModel])
  items!: MentionNotificationModel[];
  @Field(() => Int) total!: number;
  @Field(() => Int) unread!: number;
  @Field(() => Int) page!: number;
  @Field(() => Int) totalPages!: number;
}

@Resolver()
@UseGuards(JwtAuthGuard)
export class MentionFeedResolver {
  constructor(private readonly feed: MentionFeedService) {}

  @Query(() => MentionNotificationPageModel)
  myMentions(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('page', { type: () => Int, defaultValue: 1 }) page: number,
  ) {
    return this.feed.page(viewer.id, page);
  }

  @Query(() => Int)
  myUnreadMentionCount(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.unreadCount(viewer.id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markMentionRead(
    @AuthUser() viewer: AuthenticatedUser,
    @Args('id', { type: () => ID }) id: string,
  ) {
    return this.feed.markRead(viewer.id, id);
  }

  @Mutation(() => Int, { description: 'Returns the unread count left.' })
  markAllMentionsRead(@AuthUser() viewer: AuthenticatedUser) {
    return this.feed.markAllRead(viewer.id);
  }
}
`);
make("Mention Notifications Composition", `${composition}/mention-notifications.module.ts`, [
  "Binds Forum's mention port to the Notifications inbox and publishes the",
  "member-facing mention list.",
], `import { Global, Module } from '@nestjs/common';
import { AuthModule } from '@api/modules/auth';
import { UsersModule } from '@api/modules/users';
import { ForumFactsModule } from '@api/modules/forum';
import { FORUM_MENTIONS } from '@api/modules/forum/infrastructure';
import { MentionInboxModule } from '@api/modules/notifications';
import { ForumMentionsAdapter } from './infrastructure/forum-mentions.adapter';
import { MentionFeedResolver } from './mention-feed.resolver';
import { MentionFeedService } from './mention-feed.service';

@Global()
@Module({
  imports: [AuthModule, UsersModule, ForumFactsModule, MentionInboxModule],
  providers: [
    MentionFeedService,
    MentionFeedResolver,
    { provide: FORUM_MENTIONS, useClass: ForumMentionsAdapter },
  ],
  exports: [FORUM_MENTIONS],
})
export class MentionNotificationsModule {}
`);
sub(`${api}/app.module.ts`, `    ContentReadIntegrationModule,
`, `    ContentReadIntegrationModule,
    MentionNotificationsModule,
`);
sub(`${api}/app.module.ts`, `import { ContentReadIntegrationModule }`, `import { MentionNotificationsModule } from './composition/mention-notifications/mention-notifications.module';
import { ContentReadIntegrationModule }`);
