/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub) × Media
 * 📄 File: apps/api/test/forum-media.e2e-spec.ts
 *
 * 🎯 Purpose:
 * Verifies CH-3c Media in forum posts through the shared document reference
 * pieces against migrated PostgreSQL.
 *
 * ⚠️ Important:
 * Uses an isolated schema in the disposable dss_test database only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { randomUUID } from 'node:crypto';
import {
  collectEditorMediaIds,
  createEmptyEditorDocument,
  projectEditorPlainText,
  projectEditorPublicSearch,
  validateEditorDocument,
  type EditorDocument,
} from '@dss/editor';
import { EditorContentDeliveryService } from '@api/modules/editor/application/services/editor-content-delivery.service';
import { EditorHtmlRenderer } from '@api/modules/editor/infrastructure/rendering/editor-html.renderer';
import { EditorService } from '@api/modules/editor/application/services/editor.service';
import { AuditRedactionService, AuditWriterService } from '@api/core/audit';
import { OutboxWriterService } from '@api/core/events';
import type { EditorDocumentNormalizer } from '@api/modules/editor';
import type { ForumViewerFacts } from '@api/modules/forum';
import { ForumModerationService } from '@api/modules/forum/infrastructure/prisma-forum-moderation';
import { ForumStructureService } from '@api/modules/forum/infrastructure/prisma-forum-structure';
import { ForumTopicsService } from '@api/modules/forum/infrastructure/prisma-forum-topics';
import type { ForumViewerFactsReader } from '@api/modules/forum/contracts/forum-viewer-facts.contract';
import { ForumThanksService } from '@api/modules/forum/infrastructure/prisma-forum-thanks';
import { PrismaForumReadModels } from '@api/modules/forum/infrastructure/prisma-forum-read-models';
import { ForumPostMediaResolver } from '@api/modules/forum/presentation/forum-topics.resolver';
import { ForumFileDownloadsService } from '@api/modules/forum/infrastructure/prisma-forum-file-downloads';
import { PrismaMediaAttachmentPolicy } from '@api/modules/media/infrastructure/repositories/prisma-media-attachment-policy';
import { MediaUrlSignerService } from '@api/modules/media/application/services/media-url-signer.service';
import { PrismaReferencedLinks } from '@api/modules/media/infrastructure/repositories/prisma-referenced-links';
import { PrismaMediaRepository } from '@api/modules/media/infrastructure/repositories/prisma-media.repository';
import { ForumPostMediaAdapter } from '../src/composition/media-references/infrastructure/forum-post-media.adapter';
import { PrismaMediaPublicationEvidenceReader } from '@api/modules/media/infrastructure/repositories/prisma-media-publication-evidence.reader';
import { createIsolatedApiSchemaFixture } from './helpers/migrated-api-schema.fixture';

describe('Forum post media (e2e)', () => {
  let fixture: Awaited<ReturnType<typeof createIsolatedApiSchemaFixture>>;
  let structure: ForumStructureService;
  let topics: ForumTopicsService;
  let moderation: ForumModerationService;
  let media: ForumPostMediaAdapter;
  let signer: MediaUrlSignerService;
  const facts = new Map<string, Partial<ForumViewerFacts>>();
  let viewers: ForumViewerFactsReader;

  function documentWith(mediaIds: string[]): EditorDocument {
    const empty = createEmptyEditorDocument('FORUM_REPLY');
    return {
      ...empty,
      content: {
        type: 'doc',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'See files' }] },
          ...mediaIds.map((mediaId) => ({
            type: 'attachment',
            attrs: { mediaId, label: 'file' },
          })),
        ],
      },
    };
  }

  beforeAll(async () => {
    fixture = await createIsolatedApiSchemaFixture();
    viewers = {
      read: (subjectId: string | null) =>
        Promise.resolve({
          subjectId,
          audienceKeys: [],
          seesAllCategories: false,
          moderatesAllCategories: false,
          canAssignModerators: false,
          canPurgeContent: false,
          ...(subjectId ? facts.get(subjectId) : {}),
        }),
    };
    const audit = new AuditWriterService(new AuditRedactionService());
    const outbox = new OutboxWriterService();
    // Test documents are passed as JSON arrays of media IDs.
    const normalize = (json: string) => {
      const document = documentWith(JSON.parse(json) as string[]);
      return {
        document,
        canonicalJson: JSON.stringify(document),
        plainText: 'See files',
        searchText: 'see files',
      };
    };
    const editor = {
      normalizeForumTopic: normalize,
      normalizeForumReply: normalize,
    } as unknown as EditorDocumentNormalizer;
    signer = new MediaUrlSignerService({
      getOrThrow: () => 'forum-media-signing-secret',
    } as never);
    media = new ForumPostMediaAdapter(
      fixture.prisma,
      new PrismaMediaAttachmentPolicy(fixture.prisma),
      new PrismaReferencedLinks(fixture.prisma, signer),
      new PrismaMediaPublicationEvidenceReader(fixture.prisma),
    );
    structure = new ForumStructureService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
    );
    topics = new ForumTopicsService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      editor,
      structure,
      {
        project: (documentJson) => Promise.resolve({ documentJson, gates: [] }),
      },
      { project: (documentJson) => Promise.resolve({ documentJson }) },
      media,
    );
    moderation = new ForumModerationService(
      fixture.prisma,
      audit,
      outbox,
      viewers,
      topics,
      media,
    );
  }, 60000);

  afterAll(async () => {
    await fixture?.close();
  });

  async function user(viewer: Partial<ForumViewerFacts> = {}) {
    const id = randomUUID();
    await fixture.prisma.user.create({
      data: {
        id,
        email: `fmedia-${id}@dss.test`,
        username: `fmedia-${id}`,
        passwordHash: 'fixture-hash',
      },
    });
    facts.set(id, viewer);
    return id;
  }

  async function file(
    ownerId: string | null,
    visibility: 'PUBLIC' | 'PRIVATE' = 'PUBLIC',
    status: 'READY' | 'PENDING' = 'READY',
  ) {
    const key = randomUUID();
    const row = await fixture.prisma.media.create({
      data: {
        ownerId,
        kind: 'DOCUMENT',
        status,
        visibility,
        storageProvider: 'LOCAL',
        bucket: 'forum-media-fixture',
        storageKey: key,
        originalFilename: `file-${key.slice(0, 6)}.pdf`,
        mimeType: 'application/pdf',
        extension: 'pdf',
        size: 1234,
        checksum: key,
      },
    });
    return row.id;
  }

  async function scene() {
    const admin = await user({
      seesAllCategories: true,
      canAssignModerators: true,
      canPurgeContent: true,
    });
    const category = await structure.createCategory(admin, {
      slug: 'c-' + randomUUID().slice(0, 8),
      title: 'Category',
      description: null,
      position: 0,
      visibility: 'PUBLIC',
      audienceKeys: [],
      active: true,
    });
    const forum = await structure.createForum(admin, {
      categoryId: category.id,
      parentId: null,
      slug: 'f',
      title: 'Forum',
      description: null,
      position: 0,
      allowsGatedContent: false,
      active: true,
    });
    const moderator = await user();
    await structure.assignModerator(admin, category.id, moderator);
    const author = await user();
    const { topic } = await topics.createTopic(author, {
      forumId: forum.id,
      kind: 'DISCUSSION',
      title: 'Files',
      documentJson: '[]',
    });
    return { admin, moderator, author, topic };
  }

  const active = async (postId: string) =>
    (await media.activeMediaIds(postId)).sort();

  it('delivers referenced private and public files by signed links', async () => {
    const s = await scene();
    const replier = await user();
    const own = await file(replier, 'PRIVATE');
    const shared = await file(s.author, 'PUBLIC');
    const post = await topics.reply(replier, {
      topicId: s.topic.id,
      documentJson: JSON.stringify([own, shared]),
      replyToNumber: null,
      quotedNumbers: [],
    });
    expect(await active(post.id)).toEqual([own, shared].sort());
    const resolver = new ForumPostMediaResolver(media);
    const read = (ids: string[], viewerId: string | null) =>
      resolver.attachments(
        {
          id: post.id,
          documentJson: JSON.stringify(documentWith(ids)),
        } as never,
        { req: { user: viewerId ? ({ id: viewerId } as never) : undefined } },
      );
    const attachments = await read([own, shared], s.author);
    expect(attachments.map(({ mediaId }) => mediaId)).toEqual([own, shared]);
    expect(attachments[0]).toMatchObject({
      mimeType: 'application/pdf',
      size: 1234,
      attached: true,
      previewUrl: null,
    });
    expect(attachments[0]).toMatchObject({
      downloadUrl: null,
      canDownload: true,
    });
    const downloads = new ForumFileDownloadsService(
      fixture.prisma,
      topics,
      viewers,
      media,
    );
    const link = await downloads.download(s.author, post.id, own);
    const token = link.replace('/api/media/signed/', '');
    const payload = signer.verify(token);
    expect(payload).toMatchObject({ mediaId: own, subjectId: s.author });
    const files = new PrismaMediaRepository(
      fixture.prisma,
      {} as never,
      {} as never,
    );
    const open = () =>
      files.findReferencedDelivery(payload.referenceId!, own, 'original');
    await expect(open()).resolves.toMatchObject({
      downloadName: expect.stringMatching(/\.pdf$/) as string,
    });
    // A link names one reference: it cannot be pointed at another file.
    await expect(
      files.findReferencedDelivery(payload.referenceId!, shared, 'original'),
    ).resolves.toBeNull();
    // Guests see the cards but get no way to download.
    const guest = await read([own, shared], null);
    expect(guest).toHaveLength(2);
    expect(guest.map(({ canDownload }) => canDownload)).toEqual([false, false]);
    // The owner's own downloads are listed but not counted.
    await downloads.download(replier, post.id, own);
    await downloads.download(replier, post.id, own);
    await downloads.download(s.author, post.id, own);
    const stats = await downloads.stats(replier, post.id, [own, shared]);
    expect(stats.counts.get(own)).toBe(2);
    // Ownership is Media's: the post author does not own the shared file.
    expect([...stats.own]).toEqual([own]);
    expect([...stats.listable]).toEqual([own]);
    const list = await downloads.downloaders(replier, post.id, own);
    expect(list.total).toBe(2);
    expect(
      list.items.map(({ userId, count }) => [userId, count]).sort(),
    ).toEqual(
      [
        [replier, 2],
        [s.author, 2],
      ].sort(),
    );
    await expect(
      downloads.downloaders(s.author, post.id, own),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      downloads.download(s.author, post.id, randomUUID()),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // The shared file belongs to s.author although replier wrote the post.
    await downloads.download(replier, post.id, shared);
    await downloads.download(s.author, post.id, shared);
    const sharedStats = await downloads.stats(s.author, post.id, [shared]);
    expect(sharedStats.counts.get(shared)).toBe(1);
    expect(sharedStats.listable.has(shared)).toBe(true);
    await expect(
      downloads.downloaders(s.author, post.id, shared),
    ).resolves.toMatchObject({ total: 2 });
    await expect(
      downloads.downloaders(replier, post.id, shared),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      downloads.downloaders(s.admin, post.id, shared),
    ).resolves.toMatchObject({ total: 2 });
    // No history for a file the post does not hold.
    await expect(
      downloads.downloaders(s.admin, post.id, randomUUID()),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    // Nor for a file that stopped being ready.
    await fixture.prisma.media.update({
      where: { id: shared },
      data: { status: 'PENDING' },
    });
    for (const viewer of [s.author, s.admin]) {
      await expect(
        downloads.downloaders(viewer, post.id, shared),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
    // Files of blocks removed from the viewer's document are never listed.
    await expect(read([], s.author)).resolves.toEqual([]);
    // Taking the file out of the post revokes links already issued.
    await fixture.prisma.mediaReference.updateMany({
      where: { id: payload.referenceId! },
      data: { removedAt: new Date() },
    });
    await expect(open()).resolves.toBeNull();
    for (const viewer of [replier, s.admin]) {
      await expect(
        downloads.downloaders(viewer, post.id, own),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(
        downloads.download(viewer, post.id, own),
      ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    }
  });

  it('gives a file owner their own file from a locked block, nothing else', async () => {
    const s = await scene();
    const owner = await user();
    const theirs = await file(owner, 'PUBLIC');
    const other = await file(s.author, 'PRIVATE');
    await fixture.prisma.forumPostingCooldown.deleteMany({
      where: { userId: s.author },
    });
    const post = await topics.reply(s.author, {
      topicId: s.topic.id,
      documentJson: JSON.stringify([theirs, other]),
      replyToNumber: null,
      quotedNumbers: [],
    });
    const gateId = randomUUID();
    const empty = createEmptyEditorDocument('FORUM_REPLY');
    await fixture.prisma.forumPost.update({
      where: { id: post.id },
      data: {
        document: {
          ...empty,
          content: {
            type: 'doc',
            content: [theirs, other].map((mediaId) => ({
              type: 'attachment',
              attrs: { mediaId, label: 'file', gateId },
            })),
          },
        } as never,
      },
    });
    const locked = new EditorContentDeliveryService(
      new EditorService(
        new EditorHtmlRenderer({ highlight: () => Promise.resolve('') }),
      ),
      {
        evaluate: (id) =>
          Promise.resolve({
            gateId: id,
            allowed: false,
            bypassed: false,
            unmet: ['REPUTATION'],
            notice: 'fixture',
          }),
      },
    );
    const gatedTopics = new ForumTopicsService(
      fixture.prisma,
      new AuditWriterService(new AuditRedactionService()),
      new OutboxWriterService(),
      viewers,
      {} as never,
      structure,
      {
        project: (documentJson) => Promise.resolve({ documentJson, gates: [] }),
      },
      locked,
      media,
    );
    const downloads = new ForumFileDownloadsService(
      fixture.prisma,
      gatedTopics,
      viewers,
      media,
    );
    const view = await gatedTopics.readablePost(owner, post.id);
    expect(view.documentJson).not.toContain(theirs);
    expect(view.documentJson).not.toContain(other);
    await expect(downloads.listed(owner, view)).resolves.toEqual([theirs]);
    const resolver = new ForumPostMediaResolver(media, downloads);
    const shown = await resolver.attachments(
      { id: post.id, documentJson: view.documentJson } as never,
      { req: { user: { id: owner } as never } },
    );
    expect(shown).toMatchObject([
      { mediaId: theirs, ownedByViewer: true, canSeeDownloaders: true },
    ]);
    await expect(downloads.download(owner, post.id, theirs)).resolves.toContain(
      '/api/media/signed/',
    );
    await expect(
      downloads.download(owner, post.id, other),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      downloads.downloaders(owner, post.id, theirs),
    ).resolves.toMatchObject({ total: 1 });
    const outsider = await user();
    await expect(
      downloads.download(outsider, post.id, theirs),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
    await expect(
      downloads.downloaders(outsider, post.id, theirs),
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('keeps one thanks per member and none for oneself', async () => {
    const s = await scene();
    const thanks = new ForumThanksService(fixture.prisma, topics);
    const [post] = (await topics.posts(s.author, s.topic.id, 1, 20)).items;
    const reader = await user();
    await thanks.set(reader, post.id, true);
    await thanks.set(reader, post.id, true);
    const reads = new PrismaForumReadModels(fixture.prisma);
    expect((await reads.postThanks([post.id])).get(post.id)).toEqual([reader]);
    await expect(thanks.set(s.author, post.id, true)).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await thanks.set(reader, post.id, false);
    expect((await reads.postThanks([post.id])).size).toBe(0);
  });

  it('shows guests only the preview of an image attached as a file', async () => {
    const s = await scene();
    const replier = await user();
    const photo = await file(replier, 'PRIVATE');
    await fixture.prisma.media.update({
      where: { id: photo },
      data: { mimeType: 'image/jpeg', extension: 'jpg' },
    });
    await fixture.prisma.mediaVariant.create({
      data: {
        mediaId: photo,
        name: 'content-640',
        storageProvider: 'LOCAL',
        bucket: 'forum-media-fixture',
        storageKey: randomUUID(),
        mimeType: 'image/webp',
        extension: 'webp',
        size: 10,
        checksum: 'preview',
      },
    });
    const post = await topics.reply(replier, {
      topicId: s.topic.id,
      documentJson: JSON.stringify([photo]),
      replyToNumber: null,
      quotedNumbers: [],
    });
    const [card] = await new ForumPostMediaResolver(media).attachments(
      {
        id: post.id,
        documentJson: JSON.stringify(documentWith([photo])),
      } as never,
      { req: { user: undefined } },
    );
    expect(card.downloadUrl).toBeNull();
    const payload = signer.verify(
      card.previewUrl!.replace('/api/media/signed/', ''),
    );
    expect(payload).toMatchObject({
      mediaId: photo,
      variantName: 'content-640',
    });
  });

  it('hides a gated file’s id and name from viewers who may not open it', async () => {
    const delivery = new EditorContentDeliveryService(
      new EditorService(
        new EditorHtmlRenderer({ highlight: () => Promise.resolve('') }),
      ),
      {
        evaluate: (gateId, viewerId) =>
          Promise.resolve({
            gateId,
            allowed: viewerId === 'insider',
            bypassed: false,
            unmet: viewerId === 'insider' ? [] : ['REPUTATION'],
            notice: 'fixture',
          }),
      },
    );
    const gateId = randomUUID();
    const mediaId = randomUUID();
    const empty = createEmptyEditorDocument('FORUM_REPLY');
    const raw = JSON.stringify({
      ...empty,
      content: {
        type: 'doc',
        content: [
          {
            type: 'attachment',
            attrs: { mediaId, label: 'secret-plan.zip', gateId },
          },
        ],
      },
    });
    const denied = await delivery.project(raw, 'outsider');
    expect(denied.documentJson).not.toContain(mediaId);
    expect(denied.documentJson).not.toContain('secret-plan');
    expect(denied.document.content.content).toEqual([
      { type: 'attachment', attrs: { gateId, unmet: ['REPUTATION'] } },
    ]);
    expect(collectEditorMediaIds(denied.document)).toEqual([]);
    // The redacted copy stays a valid document for later projections.
    await expect(
      delivery.project(denied.documentJson, 'outsider'),
    ).resolves.toBeDefined();
    const allowed = await delivery.project(raw, 'insider');
    expect(collectEditorMediaIds(allowed.document)).toEqual([mediaId]);
    // The name never reaches search, excerpts or edit history.
    const document = JSON.parse(raw) as EditorDocument;
    expect(projectEditorPlainText(document)).toBe('');
    expect(projectEditorPublicSearch(document)).toEqual({
      searchText: '',
      hasContentGates: true,
    });
    // News redacts files through the same projection, so it accepts file gates;
    // other content types do not redact files and refuse them.
    expect(validateEditorDocument({ ...document, profile: 'NEWS' }).valid).toBe(
      true,
    );
    expect(
      validateEditorDocument({ ...document, profile: 'COMMENT' }).valid,
    ).toBe(false);
  });

  it('rejects files that are not ready or belong privately to someone else', async () => {
    const s = await scene();
    const replier = await user();
    for (const mediaId of [
      await file(replier, 'PRIVATE', 'PENDING'),
      await file(s.author, 'PRIVATE'),
      randomUUID(),
    ]) {
      await expect(
        topics.reply(replier, {
          topicId: s.topic.id,
          documentJson: JSON.stringify([mediaId]),
          replyToNumber: null,
          quotedNumbers: [],
        }),
      ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    }
  });

  it('lets a moderator keep the author’s private file but not add another one', async () => {
    const s = await scene();
    const authorPrivate = await file(s.author, 'PRIVATE');
    const posts = await fixture.prisma.forumPost.findFirstOrThrow({
      where: { topicId: s.topic.id, number: 1 },
    });
    const withFile = await topics.editPost(s.author, {
      postId: posts.id,
      expectedRevision: posts.revision,
      documentJson: JSON.stringify([authorPrivate]),
    });
    expect(await active(posts.id)).toEqual([authorPrivate]);
    const edited = await topics.editPost(s.moderator, {
      postId: posts.id,
      expectedRevision: withFile.revision,
      documentJson: JSON.stringify([authorPrivate]),
    });
    expect(await active(posts.id)).toEqual([authorPrivate]);
    const strangerPrivate = await file(s.author, 'PRIVATE');
    await expect(
      topics.editPost(s.moderator, {
        postId: posts.id,
        expectedRevision: edited.revision,
        documentJson: JSON.stringify([authorPrivate, strangerPrivate]),
      }),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    // Removing a file from the document releases only that reference.
    await topics.editPost(s.moderator, {
      postId: posts.id,
      expectedRevision: edited.revision,
      documentJson: '[]',
    });
    expect(await active(posts.id)).toEqual([]);
    await expect(
      fixture.prisma.media.count({ where: { id: authorPrivate } }),
    ).resolves.toBe(1);
  });

  it('keeps references through hide and delete and releases them only on purge', async () => {
    const s = await scene();
    const replier = await user();
    const shared = await file(replier);
    const post = await topics.reply(replier, {
      topicId: s.topic.id,
      documentJson: JSON.stringify([shared]),
      replyToNumber: null,
      quotedNumbers: [],
    });
    await moderation.hidePost(s.moderator, post.id, 'Check the license');
    expect(await active(post.id)).toEqual([shared]);
    await moderation.restorePost(s.moderator, post.id);
    await moderation.deletePost(s.moderator, post.id, 'Duplicate');
    expect(await active(post.id)).toEqual([shared]);
    await moderation.purgePost(s.admin, post.id, 'Legal request');
    expect(await active(post.id)).toEqual([]);
    await expect(
      fixture.prisma.media.count({ where: { id: shared } }),
    ).resolves.toBe(1);
  });
});
