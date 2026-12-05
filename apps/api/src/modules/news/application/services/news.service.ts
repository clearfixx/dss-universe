/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News
 * 📄 File: apps/api/src/modules/news/application/services/news.service.ts
 *
 * 🎯 Purpose:
 * Coordinates News draft validation, attachment availability and optimistic persistence.
 *
 * 🧠 Responsibilities:
 * • validates metadata and canonical NEWS documents before writes;
 * • checks author attachment availability and optimistic draft versions.
 *
 * 🏗️ Architecture:
 * News application use case; Editor normalization enters through a News-owned port.
 *
 * ⚠️ Important:
 * Draft attachment access stays News-owned; readiness is required only by workflow.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { collectEditorMediaIds, type EditorDocument } from '@dss/editor';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  NEWS_DOCUMENT_NORMALIZER,
  type NewsDocumentNormalizer,
} from '../../domain/ports/news-document-normalizer.interface';
import {
  NEWS_MEDIA_EVIDENCE,
  type NewsMediaEvidenceReader,
} from '../../domain/ports/news-media-evidence.interface';
import {
  NEWS_REPOSITORY,
  type NewsRepository,
} from '../../domain/repositories/news.repository.interface';
import type {
  CreateNewsDraftRequest,
  NewsArticle,
  NewsCalendarQuery,
  NewsEditorialListPage,
  NewsEditorialListQuery,
  SaveNewsDraftRequest,
} from '../../domain/types/news-article.type';
import { normalizeNewsTagNames } from '../../domain/rules/news-tag.rules';
import { NewsPostTemplateService } from './news-post-template.service';
import { NewsCategoryVisibilityService } from './news-category-visibility.service';

function coverMediaIds(input: { coverMediaId?: string | null }): string[] {
  return input.coverMediaId ? [input.coverMediaId] : [];
}

function templateMediaIds(template: Record<string, unknown>): string[] {
  const ids: string[] = [];
  if (typeof template.mediaId === 'string') ids.push(template.mediaId);
  if (Array.isArray(template.imageMediaIds)) {
    for (const id of template.imageMediaIds) {
      if (typeof id === 'string') ids.push(id);
    }
  }
  return ids;
}

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const LANGUAGE_PATTERN = /^[a-z]{2}(?:-[A-Z]{2})?$/;

@Injectable()
export class NewsService {
  constructor(
    @Inject(NEWS_REPOSITORY) private readonly news: NewsRepository,
    @Inject(NEWS_DOCUMENT_NORMALIZER)
    private readonly editor: NewsDocumentNormalizer,
    private readonly templates: NewsPostTemplateService,
    @Inject(NEWS_MEDIA_EVIDENCE)
    private readonly media: NewsMediaEvidenceReader,
    private readonly categories: NewsCategoryVisibilityService,
  ) {}

  async createDraft(input: CreateNewsDraftRequest): Promise<NewsArticle> {
    const title = input.title.trim();
    const short = this.shortTextOf(input);
    const shortText = short.text;
    const slug = input.slug.trim().toLowerCase();
    const language = input.language.trim();
    const coverMediaId = input.coverMediaId?.trim() || null;

    if (title.length < 3 || title.length > 180) {
      throw new BadRequestException('News title must be 3–180 characters.');
    }
    if (shortText.length < 10 || shortText.length > 500) {
      throw new BadRequestException(
        'News short text must be 10–500 characters.',
      );
    }
    if (!SLUG_PATTERN.test(slug)) {
      throw new BadRequestException('News slug has an invalid format.');
    }
    if (!LANGUAGE_PATTERN.test(language)) {
      throw new BadRequestException('News language has an invalid format.');
    }
    if (await this.news.findBySlug(language, slug)) {
      throw new ConflictException(
        'News slug already exists for this language.',
      );
    }

    const actorId = input.actorId ?? input.authorId;
    if (input.categoryId) {
      await this.categories.assertAssignable(
        input.categoryId,
        input.postType,
        actorId,
      );
    }
    const projection = this.editor.normalize(input.documentJson);
    const attachmentMediaIds = await this.validateMediaReferences(
      projection.document,
      [input.authorId, actorId],
    );
    const templateData = this.templates.normalize(
      input.postType,
      input.templateData,
    );
    await this.assertOwnMedia(
      [...coverMediaIds(input), ...templateMediaIds(templateData)],
      [input.authorId, input.actorId ?? input.authorId],
    );
    return this.news.createDraft({
      authorId: input.authorId,
      postType: input.postType,
      visibility: input.visibility,
      language,
      slug,
      title,
      shortText,
      document: projection.document,
      templateData,
      plainText: projection.plainText,
      searchText: projection.searchText,
      publicSearchText: projection.publicSearchText,
      hasContentGates: projection.hasContentGates,
      coverMediaId,
      attachmentMediaIds,
      shortDocument: short.document,
      scheduledFor: input.scheduledFor ?? null,
      allowComments: input.allowComments ?? true,
      categoryId: input.categoryId ?? null,
      tagNames: normalizeNewsTagNames(input.tagNames),
    });
  }

  findById(id: string): Promise<NewsArticle | null> {
    return this.news.findById(id);
  }

  listEditorial(input: NewsEditorialListQuery): Promise<NewsEditorialListPage> {
    return this.news.listEditorial(input);
  }

  listCalendar(input: NewsCalendarQuery): Promise<NewsArticle[]> {
    return this.news.listCalendar(input);
  }

  async saveDraft(
    actorId: string,
    input: SaveNewsDraftRequest,
    options: { canEditAny?: boolean } = {},
  ): Promise<NewsArticle> {
    if (!Number.isInteger(input.baseVersion) || input.baseVersion < 1) {
      throw new BadRequestException('News draft base version is invalid.');
    }
    const current = await this.news.findById(input.articleId);
    if (!current) throw new NotFoundException('News draft was not found.');
    // Editors with News publishing or review rights may edit any draft.
    if (current.authorId !== actorId && !options.canEditAny) {
      throw new ForbiddenException('Only the draft author may edit it.');
    }
    if (current.status !== 'DRAFT' && current.status !== 'CHANGES_REQUESTED') {
      throw new ConflictException(
        'This News article is not in an editable draft state.',
      );
    }

    const title = input.title.trim();
    const short = this.shortTextOf(input);
    const shortText = short.text;
    const slug = input.slug.trim().toLowerCase();
    const language = input.language.trim();
    const coverMediaId = input.coverMediaId?.trim() || null;
    this.assertMetadata(title, shortText, slug, language);
    const slugOwner = await this.news.findBySlug(language, slug);
    if (slugOwner && slugOwner.id !== input.articleId) {
      throw new ConflictException(
        'News slug already exists for this language.',
      );
    }
    if (input.categoryId) {
      await this.categories.assertAssignable(
        input.categoryId,
        input.postType,
        actorId,
      );
    }
    const projection = this.editor.normalize(input.documentJson);
    const attachmentMediaIds = await this.validateMediaReferences(
      projection.document,
      [current.authorId, actorId],
    );
    const templateData = this.templates.normalize(
      input.postType,
      input.templateData,
    );
    await this.assertOwnMedia(
      [...coverMediaIds(input), ...templateMediaIds(templateData)],
      [current.authorId, actorId],
    );
    const saved = await this.news.saveDraft({
      articleId: input.articleId,
      authorId: actorId,
      ownerId: current.authorId,
      baseVersion: input.baseVersion,
      changeSummary: input.changeSummary?.trim() || null,
      postType: input.postType,
      visibility: input.visibility,
      language,
      slug,
      title,
      shortText,
      document: projection.document,
      templateData,
      plainText: projection.plainText,
      searchText: projection.searchText,
      publicSearchText: projection.publicSearchText,
      hasContentGates: projection.hasContentGates,
      coverMediaId,
      attachmentMediaIds,
      shortDocument: short.document,
      // undefined keeps the stored date: non-publishers never change it.
      scheduledFor: input.scheduledFor,
      allowComments: input.allowComments ?? true,
      categoryId: input.categoryId ?? null,
      tagNames: normalizeNewsTagNames(input.tagNames),
    });
    if (!saved) {
      throw new ConflictException(
        'The News draft changed in another session. Restore the latest version before continuing.',
      );
    }
    return saved;
  }

  /** Short text: the rich document's plain text when the editor produced it. */
  private shortTextOf(input: {
    shortText: string;
    shortDocumentJson?: string | null;
  }): { text: string; document: EditorDocument | null } {
    if (!input.shortDocumentJson) {
      return { text: input.shortText.trim(), document: null };
    }
    const projection = this.editor.normalize(input.shortDocumentJson);
    return { text: projection.plainText.trim(), document: projection.document };
  }

  private assertMetadata(
    title: string,
    shortText: string,
    slug: string,
    language: string,
  ): void {
    if (title.length < 3 || title.length > 180) {
      throw new BadRequestException('News title must be 3–180 characters.');
    }
    if (shortText.length < 10 || shortText.length > 500) {
      throw new BadRequestException(
        'News short text must be 10–500 characters.',
      );
    }
    if (!SLUG_PATTERN.test(slug)) {
      throw new BadRequestException('News slug has an invalid format.');
    }
    if (!LANGUAGE_PATTERN.test(language)) {
      throw new BadRequestException('News language has an invalid format.');
    }
  }

  /** Cover, video and gallery files must belong to the author or the editor. */
  private async assertOwnMedia(
    ids: string[],
    ownerIds: string[],
  ): Promise<void> {
    await Promise.all(
      [...new Set(ids)].map(async (id) => {
        const media = await this.media.findById(id);
        const owned =
          media?.ownerId !== null &&
          media?.ownerId !== undefined &&
          ownerIds.includes(media.ownerId);
        // An unknown id is an opaque coordinate (no file to expose); an existing
        // file must belong to the author or an editor, or be public.
        if (media && !owned && !media.isPublic) {
          throw new BadRequestException(
            'News media is unavailable to this author.',
          );
        }
      }),
    );
  }

  private async validateMediaReferences(
    document: import('@dss/editor').EditorDocument,
    ownerIds: string[],
  ): Promise<string[]> {
    // News claims attachments only (Content Gate payloads included).
    const ids = collectEditorMediaIds(document, ['attachment']);
    await Promise.all(
      ids.map(async (id) => {
        const media = await this.media.findById(id);
        const owned =
          media?.ownerId !== null &&
          media?.ownerId !== undefined &&
          ownerIds.includes(media.ownerId);
        if (!media || (!owned && !media.isPublic)) {
          throw new BadRequestException(
            'News attachment is unavailable to this author.',
          );
        }
      }),
    );
    return ids;
  }
}
