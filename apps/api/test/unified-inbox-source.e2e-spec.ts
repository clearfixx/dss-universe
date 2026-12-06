/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications E2E
 * 📄 File: apps/api/test/unified-inbox-source.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Verifies cross-table keyset order, recipient isolation and read writes
 * against a fully migrated disposable PostgreSQL schema.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import { PrismaUnifiedInboxSource } from '../src/modules/notifications/infrastructure/prisma-unified-inbox-source';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Unified inbox source (e2e)', () => {
  it('scans tied rows across source tables without leaks or duplicates', async () => {
    const fixture = await createIsolatedApiSchemaFixture();
    try {
      const recipientId = randomUUID();
      const otherId = randomUUID();
      const actorId = randomUUID();
      await fixture.prisma.user.createMany({
        data: [recipientId, otherId, actorId].map((id) => ({
          id,
          username: id,
          email: `${id}@dss.test`,
          passwordHash: 'synthetic-not-delivered',
        })),
      });
      const at = new Date('2026-12-06T00:00:00.000Z');
      const older = new Date('2026-12-05T00:00:00.000Z');
      const mentionId = 'forum-mention-a';
      const researchMentionId = '11111111-1111-4111-8111-111111111111';
      const researchMentionId2 = '11111111-1111-4111-8111-111111111112';
      const reviewId = '22222222-2222-4222-8222-222222222222';
      const subscriptionId = '33333333-3333-4333-8333-333333333333';
      await fixture.prisma.mentionNotification.createMany({
        data: [
          {
            id: mentionId,
            recipientId,
            actorId,
            sourceType: 'ForumPost',
            sourceId: 'post-a',
            createdAt: at,
          },
          {
            id: 'forum-mention-old',
            recipientId,
            actorId,
            sourceType: 'ForumPost',
            sourceId: 'post-old',
            createdAt: older,
          },
          {
            id: 'forum-mention-retracted',
            recipientId,
            actorId,
            sourceType: 'ForumPost',
            sourceId: 'post-retracted',
            createdAt: at,
            retractedAt: at,
          },
          {
            id: 'forum-mention-other',
            recipientId: otherId,
            actorId,
            sourceType: 'ForumPost',
            sourceId: 'post-other',
            createdAt: at,
          },
        ],
      });
      await fixture.prisma.researchMentionNotification.createMany({
        data: [researchMentionId, researchMentionId2].map((id) => ({
          id,
          recipientId,
          pageId: `page-${id}`,
          factId: `fact-${id}`,
          sourceRevisionId: `revision-${id}`,
          actorId,
          occurredAt: at,
        })),
      });
      await fixture.prisma.researchReviewNotification.create({
        data: {
          id: reviewId,
          recipientId,
          pageId: 'page-b',
          revisionId: 'revision-b',
          decisionEventId: 'decision-b',
          actorId,
          kind: 'PUBLISHED',
          occurredAt: at,
        },
      });
      await fixture.prisma.researchSubscriptionNotification.create({
        data: {
          id: subscriptionId,
          recipientId,
          pageId: 'page-c',
          factId: 'fact-c',
          occurredAt: at,
        },
      });

      const source = new PrismaUnifiedInboxSource(fixture.prisma);
      const seen: string[] = [];
      let before: Parameters<typeof source.scan>[1] = null;
      for (;;) {
        const page = await source.scan(recipientId, before, 2);
        if (page.length === 0) break;
        seen.push(...page.map((item) => item.id));
        const last = page[page.length - 1];
        before = { at: last.at, kind: last.kind, id: last.id };
      }
      expect(seen).toEqual([
        subscriptionId,
        reviewId,
        researchMentionId2,
        researchMentionId,
        mentionId,
        'forum-mention-old',
      ]);
      expect(await source.scan(otherId, null, 10)).toHaveLength(1);

      await source.markRead(recipientId, 'FORUM_MENTION', [
        mentionId,
        'forum-mention-other',
        'forum-mention-retracted',
      ]);
      const read = await fixture.prisma.mentionNotification.findUniqueOrThrow({
        where: { id: mentionId },
        select: { readAt: true },
      });
      expect(read.readAt).toBeInstanceOf(Date);
      expect(
        await fixture.prisma.mentionNotification.findUniqueOrThrow({
          where: { id: 'forum-mention-other' },
          select: { readAt: true },
        }),
      ).toEqual({ readAt: null });
      expect(
        await fixture.prisma.mentionNotification.findUniqueOrThrow({
          where: { id: 'forum-mention-retracted' },
          select: { readAt: true },
        }),
      ).toEqual({ readAt: null });
    } finally {
      await fixture.close();
    }
  }, 120000);
});
