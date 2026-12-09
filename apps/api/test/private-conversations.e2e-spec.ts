import { randomUUID } from 'node:crypto';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { OutboxWriterService } from '@api/core/events';
import { PrismaPrivateMessageMedia } from '../src/modules/media/infrastructure/repositories/prisma-private-message-media';
import { PrismaPrivateConversations } from '../src/modules/communications/infrastructure/prisma-private-conversations';
import { PrismaUnifiedInboxSource } from '../src/modules/notifications/infrastructure/prisma-unified-inbox-source';
import { PrismaPrivateMessageVisibility } from '../src/modules/communications/infrastructure/prisma-private-message-visibility';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Private conversations (migrated schema)', () => {
  jest.setTimeout(30_000);

  it('keeps one ordered pair and unique sequences under simultaneous sends', async () => {
    const fixture = await createIsolatedApiSchemaFixture();
    try {
      const [alice, bob] = [randomUUID(), randomUUID()];
      await fixture.prisma.user.createMany({
        data: [alice, bob].map((id) => ({
          id,
          username: id,
          email: `${id}@dss.test`,
          passwordHash: 'synthetic-not-delivered',
        })),
      });
      const store = new PrismaPrivateConversations(
        fixture.prisma,
        new PrismaPrivateMessageMedia(fixture.prisma),
        new OutboxWriterService(),
        new AuditWriterService(new AuditRedactionService()),
      );
      const sent = await Promise.all([
        store.send(alice, bob, 'first', []),
        store.send(bob, alice, 'second', []),
      ]);
      expect(new Set(sent.map((message) => message.conversationId)).size).toBe(
        1,
      );
      expect(sent.map((message) => message.sequence).sort()).toEqual([1, 2]);
      expect(await fixture.prisma.privateConversation.count()).toBe(1);
    } finally {
      await fixture.close();
    }
  });

  it('attaches only a READY file available to the sender and retracts it on purge', async () => {
    const fixture = await createIsolatedApiSchemaFixture();
    try {
      const [alice, bob, stranger] = [randomUUID(), randomUUID(), randomUUID()];
      await fixture.prisma.user.createMany({
        data: [alice, bob, stranger].map((id) => ({
          id,
          username: id,
          email: `${id}@dss.test`,
          passwordHash: 'synthetic-not-delivered',
        })),
      });
      const own = randomUUID();
      const foreign = randomUUID();
      await fixture.prisma.media.createMany({
        data: [
          { id: own, ownerId: alice, visibility: 'PRIVATE' as const },
          { id: foreign, ownerId: stranger, visibility: 'PRIVATE' as const },
        ].map((file) => ({
          ...file,
          kind: 'DOCUMENT' as const,
          status: 'READY' as const,
          bucket: 'test',
          storageKey: file.id,
          originalFilename: 'note.txt',
          mimeType: 'text/plain',
          extension: 'txt',
          size: 4,
          checksum: file.id,
        })),
      });
      const media = new PrismaPrivateMessageMedia(fixture.prisma);
      const store = new PrismaPrivateConversations(
        fixture.prisma,
        media,
        new OutboxWriterService(),
        new AuditWriterService(new AuditRedactionService()),
      );
      await expect(
        store.send(alice, bob, 'forbidden', [foreign]),
      ).rejects.toThrow();
      const message = await store.send(alice, bob, '', [own]);
      expect(message.attachments).toEqual([
        {
          mediaId: own,
          filename: 'note.txt',
          mimeType: 'text/plain',
          size: 4,
        },
      ]);
      expect(await store.canReadAttachment(bob, message.id)).toBe(true);
      expect(await store.canReadAttachment(stranger, message.id)).toBe(false);
      await store.hide(bob, message.conversationId);
      expect(await store.canReadAttachment(bob, message.id)).toBe(false);
      await store.purge(stranger, message.id, 'privacy request');
      expect(
        (
          await fixture.prisma.mediaReference.findFirstOrThrow({
            where: { targetType: 'PrivateMessage', targetId: message.id },
          })
        ).removedAt,
      ).toBeInstanceOf(Date);
    } finally {
      await fixture.close();
    }
  });
  it('isolates deletion and read cursors for each participant, then resumes on a new message', async () => {
    const fixture = await createIsolatedApiSchemaFixture();
    try {
      const [alice, bob, stranger] = [randomUUID(), randomUUID(), randomUUID()];
      await fixture.prisma.user.createMany({
        data: [alice, bob, stranger].map((id) => ({
          id,
          username: id,
          email: `${id}@dss.test`,
          passwordHash: 'synthetic-not-delivered',
        })),
      });
      const media = new PrismaPrivateMessageMedia(fixture.prisma);
      const store = new PrismaPrivateConversations(
        fixture.prisma,
        media,
        new OutboxWriterService(),
        new AuditWriterService(new AuditRedactionService()),
      );
      const first = await store.send(alice, bob, 'hello', []);
      const notificationId = randomUUID();
      await fixture.prisma.domainNotification.create({
        data: {
          id: notificationId,
          recipientId: bob,
          eventId: randomUUID(),
          kind: 'DIRECT_MESSAGE',
          sourceType: 'PrivateMessage',
          sourceId: first.id,
          interactionTargetId: first.conversationId,
          actorId: alice,
          occurredAt: first.createdAt,
        },
      });
      const inbox = new PrismaUnifiedInboxSource(fixture.prisma);
      const visibility = new PrismaPrivateMessageVisibility(fixture.prisma);
      expect(await visibility.visibleMessages(bob, [first.id])).toEqual(
        new Set([first.id]),
      );
      expect(
        (await inbox.scan(bob, null, 10)).find(
          (row) => row.id === notificationId,
        ),
      ).toMatchObject({
        kind: 'DIRECT_MESSAGE',
        privateMessageId: first.id,
        privateConversationId: first.conversationId,
      });
      await inbox.markRead(bob, 'DIRECT_MESSAGE', [notificationId]);
      expect(
        (
          await fixture.prisma.domainNotification.findUniqueOrThrow({
            where: { id: notificationId },
            select: { readAt: true },
          })
        ).readAt,
      ).toBeInstanceOf(Date);
      expect(first.sequence).toBe(1);
      expect((await store.list(bob, null, 10))[0]).toMatchObject({
        id: first.conversationId,
        unread: 1,
      });
      expect(await store.canReadAttachment(stranger, first.id)).toBe(false);
      await expect(
        store.messages(stranger, first.conversationId, null, 10),
      ).rejects.toThrow();
      await store.hide(alice, first.conversationId);
      expect(await visibility.visibleMessages(bob, [first.id])).toEqual(
        new Set([first.id]),
      );
      expect(await store.list(alice, null, 10)).toEqual([]);
      expect(
        await store.messages(alice, first.conversationId, null, 10),
      ).toEqual([]);
      expect(
        (await store.messages(bob, first.conversationId, null, 10)).map(
          (item) => item.body,
        ),
      ).toEqual(['hello']);
      await store.markRead(bob, first.conversationId, 1);
      expect((await store.list(bob, null, 10))[0].unread).toBe(0);
      const second = await store.send(bob, alice, 'again', []);
      expect(second.sequence).toBe(2);
      expect((await store.list(alice, null, 10))[0]).toMatchObject({
        unread: 1,
      });
      expect(
        (await store.messages(alice, first.conversationId, null, 10)).map(
          (item) => item.body,
        ),
      ).toEqual(['again']);
      await store.hide(bob, first.conversationId);
      expect(
        await visibility.visibleMessages(bob, [first.id, second.id]),
      ).toEqual(new Set());
      expect(await store.messages(bob, first.conversationId, null, 10)).toEqual(
        [],
      );
      expect(
        await store.messages(alice, first.conversationId, null, 10),
      ).toHaveLength(1);
      expect(
        await fixture.prisma.outboxEvent.count({
          where: { eventName: 'notifications.private-message.sent.v1' },
        }),
      ).toBe(2);
    } finally {
      await fixture.close();
    }
  });

  it('rejects blocked sends and permits only a visible recipient to report a message', async () => {
    const fixture = await createIsolatedApiSchemaFixture();
    try {
      const [alice, bob, stranger] = [randomUUID(), randomUUID(), randomUUID()];
      await fixture.prisma.user.createMany({
        data: [alice, bob, stranger].map((id) => ({
          id,
          username: id,
          email: `${id}@dss.test`,
          passwordHash: 'synthetic-not-delivered',
        })),
      });
      const store = new PrismaPrivateConversations(
        fixture.prisma,
        new PrismaPrivateMessageMedia(fixture.prisma),
        new OutboxWriterService(),
        new AuditWriterService(new AuditRedactionService()),
      );
      const message = await store.send(alice, bob, 'reportable', []);
      await expect(
        store.report(stranger, message.id, 'SPAM', 'spam'),
      ).rejects.toThrow();
      await expect(
        store.report(alice, message.id, 'SPAM', 'spam'),
      ).rejects.toThrow();
      const reportId = await store.report(bob, message.id, 'SPAM', 'spam');
      expect(await store.report(bob, message.id, 'SPAM', 'duplicate')).toBe(
        reportId,
      );
      expect(await fixture.prisma.privateMessageReport.count()).toBe(1);
      expect((await store.reportedMessage(stranger, reportId)).body).toBe(
        'reportable',
      );
      await expect(
        store.purge(stranger, message.id, 'privacy request'),
      ).rejects.toThrow();
      await fixture.prisma.privateMessageReport.update({
        where: { id: reportId },
        data: { status: 'RESOLVED' },
      });
      await store.purge(stranger, message.id, 'privacy request');
      expect((await store.reportedMessage(stranger, reportId)).body).toBeNull();
      expect(await store.canReadAttachment(bob, message.id)).toBe(false);
      expect(
        (
          await fixture.prisma.auditRecord.findMany({
            where: { targetType: 'PrivateMessage', targetId: message.id },
          })
        ).some((record) => record.action === 'communications.message.purged'),
      ).toBe(true);
      await fixture.prisma.userBlock.create({
        data: { blockerId: bob, blockedId: alice },
      });
      await expect(store.send(alice, bob, 'blocked', [])).rejects.toThrow();
      expect(await fixture.prisma.privateMessage.count()).toBe(1);
    } finally {
      await fixture.close();
    }
  });
});
