/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Tests
 * 📄 File: apps/api/src/modules/news/application/services/news.service.spec.ts
 *
 * 🎯 Purpose:
 * Verifies canonical draft inputs, attachment checks and optimistic conflict behavior.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException, ConflictException } from '@nestjs/common';
import { createEmptyEditorDocument } from '@dss/editor';

import type { NewsDocumentNormalizer } from '../../domain/ports/news-document-normalizer.interface';
import type { NewsMediaEvidenceReader } from '../../domain/ports/news-media-evidence.interface';
import type { NewsRepository } from '../../domain/repositories/news.repository.interface';
import type { NewsArticle } from '../../domain/types/news-article.type';
import { NewsPostTemplateService } from './news-post-template.service';
import { NewsService } from './news.service';

describe('NewsService', () => {
  const document = createEmptyEditorDocument('NEWS');
  let repository: jest.Mocked<NewsRepository>;
  let editor: NewsDocumentNormalizer;
  let service: NewsService;
  let categories: { assertAssignable: jest.Mock };
  let createDraft: jest.Mock;
  let saveDraft: jest.Mock;
  let normalize: jest.Mock;
  let findMediaById: jest.Mock;

  beforeEach(() => {
    createDraft = jest.fn();
    saveDraft = jest.fn();
    normalize = jest.fn().mockReturnValue({
      document,
      canonicalJson: JSON.stringify(document),
      plainText: 'Full news text',
      searchText: 'full news text',
      publicSearchText: 'public news text',
      hasContentGates: true,
    });
    findMediaById = jest.fn();
    repository = {
      createDraft,
      findById: jest.fn(),
      categoryGates: jest.fn().mockResolvedValue({
        allowComments: true,
        allowRating: true,
        categoryIds: [],
      }),
      categoryVisibilityFacts: jest.fn().mockResolvedValue([]),
      findBySlug: jest.fn().mockResolvedValue(null),
      listEditorial: jest.fn(),
      listCalendar: jest.fn(),
      saveDraft,
    };
    editor = {
      normalize,
    };
    categories = { assertAssignable: jest.fn().mockResolvedValue(undefined) };
    service = new NewsService(
      repository,
      editor,
      new NewsPostTemplateService(),
      { findById: findMediaById } satisfies NewsMediaEvidenceReader,
      categories as never,
    );
  });
  it('checks category assignment for the acting editor before saving', async () => {
    repository.createDraft.mockResolvedValue({
      id: 'article-1',
    } as NewsArticle);
    await service.createDraft({
      authorId: 'author-1',
      actorId: 'editor-1',
      postType: 'STANDARD',
      visibility: 'PUBLIC',
      language: 'uk',
      slug: 'station-update',
      title: 'Station update',
      shortText: 'A concise station update.',
      documentJson: JSON.stringify(document),
      coverMediaId: null,
      categoryId: 'staff',
    });
    expect(categories.assertAssignable).toHaveBeenCalledWith(
      'staff',
      'STANDARD',
      'editor-1',
    );
  });
  it('rejects a hidden category before anything is written', async () => {
    categories.assertAssignable.mockRejectedValue(new Error('hidden'));
    await expect(
      service.createDraft({
        authorId: 'author-1',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'station-update',
        title: 'Station update',
        shortText: 'A concise station update.',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
        categoryId: 'staff',
      }),
    ).rejects.toThrow('hidden');
    expect(createDraft).not.toHaveBeenCalled();
  });
  it('normalizes a NEWS document and creates the canonical draft', async () => {
    const created = { id: 'article-1' } as NewsArticle;
    repository.createDraft.mockResolvedValue(created);

    await expect(
      service.createDraft({
        authorId: 'author-1',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'station-update',
        title: ' Station update ',
        shortText: ' A concise station update. ',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
      }),
    ).resolves.toBe(created);

    expect(normalize).toHaveBeenCalledWith(JSON.stringify(document));
    expect(createDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Station update',
        shortText: 'A concise station update.',
        document,
        plainText: 'Full news text',
        publicSearchText: 'public news text',
        hasContentGates: true,
        templateData: {},
      }),
    );
  });

  it('rejects invalid metadata before persistence', async () => {
    await expect(
      service.createDraft({
        authorId: 'author-1',
        postType: 'TEXT',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'Invalid Slug',
        title: 'Valid title',
        shortText: 'A valid short description.',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(createDraft).not.toHaveBeenCalled();
  });

  it('extracts unique owned attachment identities from the canonical document', async () => {
    const attachmentId = '123e4567-e89b-42d3-a456-426614174000';
    const documentWithAttachment = {
      ...document,
      content: {
        ...document.content,
        content: [
          ...(document.content.content ?? []),
          {
            type: 'attachment' as const,
            attrs: { mediaId: attachmentId, label: 'Guide' },
          },
        ],
      },
    };
    normalize.mockReturnValueOnce({
      document: documentWithAttachment,
      plainText: 'Full news text',
      searchText: 'full news text',
      publicSearchText: 'public news text',
      hasContentGates: true,
    });
    findMediaById.mockResolvedValue({ ownerId: 'author-1', isPublic: false });
    createDraft.mockResolvedValue({ id: 'article-1' });

    await service.createDraft({
      authorId: 'author-1',
      postType: 'STANDARD',
      visibility: 'PUBLIC',
      language: 'uk',
      slug: 'attachment-guide',
      title: 'Attachment guide',
      shortText: 'A concise attachment guide.',
      documentJson: JSON.stringify(documentWithAttachment),
      coverMediaId: null,
    });

    expect(createDraft).toHaveBeenCalledWith(
      expect.objectContaining({ attachmentMediaIds: [attachmentId] }),
    );
  });

  it('rejects a slug already owned in the same language', async () => {
    repository.findBySlug.mockResolvedValue({ id: 'existing' } as NewsArticle);
    await expect(
      service.createDraft({
        authorId: 'author-1',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'station-update',
        title: 'Station update',
        shortText: 'A concise station update.',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('advances an owned draft from the supplied optimistic version', async () => {
    const current = {
      id: 'article-1',
      authorId: 'author-1',
      status: 'DRAFT',
      currentVersion: 1,
    } as NewsArticle;
    repository.findById.mockResolvedValue(current);
    repository.findBySlug.mockResolvedValue(current);
    saveDraft.mockResolvedValue({
      ...current,
      currentVersion: 2,
    });

    await expect(
      service.saveDraft('author-1', {
        articleId: 'article-1',
        baseVersion: 1,
        changeSummary: 'Expanded intro',
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'station-update',
        title: 'Station update',
        shortText: 'A concise station update.',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
      }),
    ).resolves.toMatchObject({ currentVersion: 2 });
    expect(saveDraft).toHaveBeenCalledWith(
      expect.objectContaining({
        articleId: 'article-1',
        authorId: 'author-1',
        baseVersion: 1,
        document,
        templateData: {},
        publicSearchText: 'public news text',
        hasContentGates: true,
      }),
    );
  });

  it('surfaces an optimistic conflict instead of overwriting a newer draft', async () => {
    const current = {
      id: 'article-1',
      authorId: 'author-1',
      status: 'DRAFT',
      currentVersion: 2,
    } as NewsArticle;
    repository.findById.mockResolvedValue(current);
    repository.findBySlug.mockResolvedValue(current);
    saveDraft.mockResolvedValue(null);

    await expect(
      service.saveDraft('author-1', {
        articleId: 'article-1',
        baseVersion: 1,
        changeSummary: null,
        postType: 'STANDARD',
        visibility: 'PUBLIC',
        language: 'uk',
        slug: 'station-update',
        title: 'Station update',
        shortText: 'A concise station update.',
        documentJson: JSON.stringify(document),
        coverMediaId: null,
      }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
