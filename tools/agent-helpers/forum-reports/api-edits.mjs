// One-off edit: schema, wiring and closing reports when a post is removed.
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

edit("apps/api/prisma/schema.prisma", [
  [
    `  acceptedFor ForumTopic?          @relation("ForumAcceptedAnswer")
  network     ForumPostNetwork?
`,
    `  acceptedFor ForumTopic?          @relation("ForumAcceptedAnswer")
  network     ForumPostNetwork?
  reports     ForumPostReport[]
`,
  ],
  [
    `  forumModeratorRoles     ForumModeratorAssignment[]   @relation("ForumModerator")`,
    `  forumPostReports        ForumPostReport[]            @relation("ForumPostReporter")
  forumModeratorRoles     ForumModeratorAssignment[]   @relation("ForumModerator")`,
  ],
  [
    `model ForumPostNetwork {`,
    `enum ForumReportCategory {
  SPAM
  ABUSE
  OFFTOPIC
  ILLEGAL
  OTHER
}

enum ForumReportStatus {
  OPEN
  UPHELD
  DISMISSED
}

/// A member's report of a post. One open report per person and post is
/// enforced by a partial unique index in the migration.
model ForumPostReport {
  id           String              @id @default(uuid())
  postId       String
  reporterId   String
  category     ForumReportCategory
  comment      String?
  status       ForumReportStatus   @default(OPEN)
  resolvedById String?
  resolvedAt   DateTime?
  createdAt    DateTime            @default(now())

  post     ForumPost @relation(fields: [postId], references: [id], onDelete: Restrict)
  reporter User      @relation("ForumPostReporter", fields: [reporterId], references: [id], onDelete: Restrict)

  @@index([status, createdAt])
  @@index([postId, status])
  @@map("forum_post_reports")
}

model ForumPostNetwork {`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-moderation.ts", [
  [
    `      if (updated.count !== 1) {
        throw new ForumCommandError('CONFLICT', 'The post state changed.');
      }
      await this.record(`,
    `      if (updated.count !== 1) {
        throw new ForumCommandError('CONFLICT', 'The post state changed.');
      }
      // Removing a post answers its reports, wherever it was removed from.
      if (target !== 'VISIBLE') {
        await tx.forumPostReport.updateMany({
          where: { postId, status: 'OPEN' },
          data: {
            status: 'UPHELD',
            resolvedById: actorId,
            resolvedAt: new Date(),
          },
        });
      }
      await this.record(`,
  ],
]);

edit(forum + "forum.module.ts", [
  [
    `    ForumModerationResolver,`,
    `    ForumModerationResolver,
    ForumReportsService,
    ForumReportsResolver,`,
  ],
  [
    `import { ForumModerationResolver } from './presentation/forum-moderation.resolver';`,
    `import { ForumModerationResolver } from './presentation/forum-moderation.resolver';
import { ForumReportsService } from './infrastructure/prisma-forum-reports';
import { ForumReportsResolver } from './presentation/forum-reports.resolver';`,
  ],
]);
