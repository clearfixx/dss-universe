// One-off: wires the forum trash lifecycle into existing API files.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/api/", import.meta.url);
function edit(path, from, to, all = false) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
  const next = all ? text.split(from).join(to) : text.replace(from, () => to);
  writeFileSync(url, crlf ? next.replaceAll("\n", "\r\n") : next);
}

edit(
  "prisma/schema.prisma",
  `  trashedById          String?\n  pinned `,
  `  trashedById          String?
  trashReason          ForumRemovalReason?
  trashComment         String?
  /// Set once the owner erased the content; the topic stays in the trash.
  purgedAt             DateTime?
  purgedById           String?
  purgeReason          String?
  pinned `,
);
edit(
  "prisma/schema.prisma",
  `model ForumTopic {`,
  `enum ForumRemovalReason {
  RULES
  SPAM
  FORBIDDEN
  ADVERTISING
  PERSONAL_DATA
  OTHER
}

model ForumTrashSettings {
  id            String    @id
  retentionDays Int
  /// Retention counts from here at the earliest, so enabling deletes nothing.
  enabledAt     DateTime?
  updatedById   String
  updatedAt     DateTime  @updatedAt

  @@map("forum_trash_settings")
}

model ForumTopic {`,
);

const moderation = "src/modules/forum/infrastructure/prisma-forum-moderation.ts";
edit(
  moderation,
  `  normalizeModerationReason,\n  normalizeStaffNote,`,
  `  normalizeModerationReason,
  normalizeRemovalReason,
  normalizeStaffNote,`,
);
edit(
  moderation,
  `  ForumStaffNoteView,\n  ForumStaffRole,`,
  `  ForumRemovalReason,
  ForumStaffNoteView,
  ForumStaffRole,`,
);
edit(
  moderation,
  `  trashTopic(actorId: string, topicId: string) {
    return this.moveTopic(actorId, topicId, 'TRASH');
  }`,
  `  trashTopic(
    actorId: string,
    topicId: string,
    reason: ForumRemovalReason,
    comment: string | null = null,
  ) {
    return this.moveTopic(
      actorId,
      topicId,
      'TRASH',
      normalizeRemovalReason(reason, comment),
    );
  }`,
);
edit(
  moderation,
  `    action: TopicAction,
  ): Promise<ForumTopicSummary> {`,
  `    action: TopicAction,
    removal: { reason: ForumRemovalReason; comment: string | null } | null = null,
  ): Promise<ForumTopicSummary> {`,
);
edit(
  moderation,
  `      trashedById: string | null;
    } =
      action === 'TRASH'`,
  `      trashedById: string | null;
      trashReason: ForumRemovalReason | null;
      trashComment: string | null;
    } =
      action === 'TRASH'`,
);
edit(
  moderation,
  `            trashedById: actorId,
          }`,
  `            trashedById: actorId,
            trashReason: removal?.reason ?? null,
            trashComment: removal?.comment ?? null,
          }`,
);
edit(
  moderation,
  `            trashedById: null,
          };`,
  `            trashedById: null,
            trashReason: null,
            trashComment: null,
          };`,
);
edit(
  moderation,
  `        where: { id: topicId, state: topic.state },
        data: next,`,
  `        // An erased topic has nothing left to bring back.
        where: { id: topicId, state: topic.state, purgedAt: null },
        data: next,`,
);
edit(
  moderation,
  `        { from: topic.state, to: next.state },`,
  `        {
          from: topic.state,
          to: next.state,
          ...(removal
            ? { reason: removal.reason, comment: removal.comment }
            : {}),
        },`,
);
// Post erasure moves to a shared helper so topic purge cannot drift from it.
{
  const url = new URL(moderation, root);
  const raw = readFileSync(url, "utf8");
  const crlf = raw.includes("\r\n");
  const text = raw.replaceAll("\r\n", "\n");
  const start = text.indexOf("    await this.prisma.$transaction(async (tx) => {\n      await tx.$executeRaw`SELECT set_config('dss.forum_purge', 'on'");
  const end = text.indexOf("      await this.record(tx, actorId, 'ForumPost', postId, 'post.purged'", start);
  if (start < 0 || end < 0) throw new Error("purge block missing");
  const next =
    text.slice(0, start) +
    `    await this.prisma.$transaction(async (tx) => {
      const erased = await eraseForumPost(
        tx,
        postId,
        actorId,
        purgeReason,
        this.media,
      );
      if (!erased) {
        throw new ForumCommandError('CONFLICT', 'The post state changed.');
      }
` +
    text.slice(end);
  writeFileSync(url, crlf ? next.replaceAll("\n", "\r\n") : next);
}
edit(
  moderation,
  `import { ForumTopicsService } from './prisma-forum-topics';`,
  `import { eraseForumPost } from './forum-post-erasure';
import { ForumTopicsService } from './prisma-forum-topics';`,
);

edit(
  "src/modules/forum/domain/forum-moderation.rules.ts",
  `export function canModeratePost(`,
  `export const FORUM_REMOVAL_COMMENT_MAX = 500;

/** Why a topic goes to the trash; «other» has to be explained. */
export function normalizeRemovalReason(
  reason: ForumRemovalReason,
  comment: string | null | undefined,
): { reason: ForumRemovalReason; comment: string | null } {
  if (!FORUM_REMOVAL_REASONS.includes(reason)) {
    throw new ForumCommandError('INVALID_INPUT', 'Choose a removal reason.');
  }
  const text = comment?.trim() || null;
  if (text && text.length > FORUM_REMOVAL_COMMENT_MAX) {
    throw new ForumCommandError('INVALID_INPUT', 'The comment is too long.');
  }
  if (reason === 'OTHER' && !text) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      'Explain the reason in a comment.',
    );
  }
  return { reason, comment: text };
}

export function canModeratePost(`,
);

const types = "src/modules/forum/domain/types/forum-topic.type.ts";
edit(
  types,
  `  trashedById: string | null;`,
  `  trashedById: string | null;
  trashReason: ForumRemovalReason | null;
  trashComment: string | null;`,
);
writeFileSync(
  new URL(types, root),
  readFileSync(new URL(types, root), "utf8").trimEnd() +
    `

export const FORUM_REMOVAL_REASONS = [
  'RULES',
  'SPAM',
  'FORBIDDEN',
  'ADVERTISING',
  'PERSONAL_DATA',
  'OTHER',
] as const;
export type ForumRemovalReason = (typeof FORUM_REMOVAL_REASONS)[number];
`,
);

const topics = "src/modules/forum/infrastructure/prisma-forum-topics.ts";
edit(
  topics,
  `      trashedById: row.state === 'TRASHED' ? row.trashedById : null,`,
  `      trashedById: row.state === 'TRASHED' ? row.trashedById : null,
      trashReason: row.state === 'TRASHED' ? row.trashReason : null,
      trashComment: row.state === 'TRASHED' ? row.trashComment : null,`,
);
edit(
  topics,
  `      state: 'TRASHED',
      mergedIntoTopicId: null,
      ...(term`,
  `      state: 'TRASHED',
      purgedAt: null,
      mergedIntoTopicId: null,
      ...(term`,
);
edit(
  topics,
  `          state: 'TRASHED',
          mergedIntoTopicId: null,
        },`,
  `          state: 'TRASHED',
          purgedAt: null,
          mergedIntoTopicId: null,
        },`,
);
edit(
  topics,
  `  private async moderatedForumIds(`,
  `  async moderatedForumIds(`,
);
edit(
  topics,
  `  'forum.topic_trashed',`,
  `  'forum.topic_trashed',
  'forum.topic_purged',`,
);

const topicsResolver = "src/modules/forum/presentation/forum-topics.resolver.ts";
edit(
  topicsResolver,
  `  @Field(() => ID, { nullable: true }) trashedById!: string | null;`,
  `  @Field(() => ID, { nullable: true }) trashedById!: string | null;
  @Field(() => ForumRemovalReasonEnum, { nullable: true })
  trashReason!: ForumRemovalReason | null;
  @Field(() => String, { nullable: true }) trashComment!: string | null;`,
);
edit(
  topicsResolver,
  `@ObjectType('ForumTopicFacets'`,
  `@ObjectType('ForumTopicFacets'`,
);

const modResolver = "src/modules/forum/presentation/forum-moderation.resolver.ts";
edit(
  modResolver,
  `    @Args('topicId', { type: () => ID }) topicId: string,
  ) {
    return this.execute(this.moderation.trashTopic(actor.id, topicId));`,
  `    @Args('topicId', { type: () => ID }) topicId: string,
    @Args('reason', { type: () => ForumRemovalReasonEnum })
    reason: ForumRemovalReason,
    @Args('comment', { type: () => String, nullable: true })
    comment?: string | null,
  ) {
    return this.execute(
      this.moderation.trashTopic(actor.id, topicId, reason, comment ?? null),
    );`,
);
edit(
  modResolver,
  `import type { ForumStaffRole } from '../domain/types/forum-topic.type';`,
  `import type {
  ForumRemovalReason,
  ForumStaffRole,
} from '../domain/types/forum-topic.type';`,
);
edit(
  modResolver,
  `import { ForumStaffNoteModel, StaffRoleEnum } from './forum-shared.models';`,
  `import {
  ForumRemovalReasonEnum,
  ForumStaffNoteModel,
  StaffRoleEnum,
} from './forum-shared.models';`,
);

const adapter = "src/modules/forum/infrastructure/forum-viewer-facts.adapter.ts";
edit(
  adapter,
  `      // Enable only with a verified, immutable owner subject. Roles are delegable.
      canPurgeContent: false,`,
  `      // Only the one account named by the server operator: roles are
      // delegable, so no role or permission can grant this. Unset means nobody.
      canPurgeContent:
        subjectId === this.config?.get<string>('FORUM_PURGE_OWNER_ID')?.trim(),`,
);
edit(
  adapter,
  `    private readonly subjects: SubjectAccessReader,
  ) {}`,
  `    private readonly subjects: SubjectAccessReader,
    @Optional() private readonly config?: ConfigService,
  ) {}`,
);
edit(
  adapter,
  `import { Inject, Injectable } from '@nestjs/common';`,
  `import { Inject, Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';`,
);

const mod = "src/modules/forum/forum.module.ts";
edit(
  mod,
  `import { ForumBookmarksService }`,
  `import {
  ForumTrashPurgeRunner,
  ForumTrashService,
} from './infrastructure/prisma-forum-trash';
import { ForumTrashResolver } from './presentation/forum-trash.resolver';
import { ForumJournalService } from './infrastructure/prisma-forum-journal';
import { ForumJournalResolver } from './presentation/forum-journal.resolver';
import { ForumBookmarksService }`,
);
edit(
  mod,
  `    ForumBookmarksService,\n`,
  `    ForumTrashService,
    ForumTrashPurgeRunner,
    ForumTrashResolver,
    ForumJournalService,
    ForumJournalResolver,
    ForumBookmarksService,
`,
);
console.log("api edits applied");
