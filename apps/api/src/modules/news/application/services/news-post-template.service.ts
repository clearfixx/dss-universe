import { BadRequestException, Injectable } from '@nestjs/common';
import type {
  NewsArticle,
  NewsPostType,
} from '../../domain/types/news-article.type';

type MediaSource = {
  sourceType: 'DSS_MEDIA' | 'EXTERNAL_URL';
  mediaId?: string;
  url?: string;
};

const SOURCE_MAX_LENGTH = 200;
const TOC_MAX_ENTRIES = 30;

@Injectable()
export class NewsPostTemplateService {
  normalize(postType: NewsPostType, value: unknown): Record<string, unknown> {
    const { source, toc, ...typed } = this.object(value);
    const template = this.normalizeType(postType, typed);
    const origin = this.nonEmpty(source);
    // The source credit and the contents list are shared by every type.
    const withSource = origin
      ? { ...template, source: origin.slice(0, SOURCE_MAX_LENGTH) }
      : template;
    const contents = this.contents(toc);
    return contents.length ? { ...withSource, toc: contents } : withSource;
  }

  /** Manual contents entries: a title and the heading it links to. */
  private contents(value: unknown): Array<{ title: string; target: string }> {
    if (value === undefined || value === null) return [];
    if (!Array.isArray(value) || value.length > TOC_MAX_ENTRIES) {
      throw new BadRequestException(
        `News contents must be a list of at most ${TOC_MAX_ENTRIES} entries.`,
      );
    }
    return value.map((entry: unknown) => {
      const item = this.object(entry);
      const title = this.nonEmpty(item.title);
      const target = this.nonEmpty(item.target);
      if (!title || !target || title.length > 120 || target.length > 200) {
        throw new BadRequestException(
          'Each News contents entry needs a title (120 characters) and a heading.',
        );
      }
      return { title, target };
    });
  }

  private normalizeType(
    postType: NewsPostType,
    data: Record<string, unknown>,
  ): Record<string, unknown> {
    if (postType === 'STANDARD' || postType === 'TEXT') return {};
    if (postType === 'GALLERY') {
      const ids = data.imageMediaIds ?? [];
      // Galleries hold at most five images (editorial limit for News).
      if (!Array.isArray(ids) || ids.length > 5) {
        throw new BadRequestException(
          'Gallery template requires a bounded imageMediaIds array of at most five images.',
        );
      }
      const normalizedIds: string[] = [];
      for (const id of ids as unknown[]) {
        if (typeof id !== 'string' || id.trim().length === 0) {
          throw new BadRequestException(
            'Gallery template requires a bounded imageMediaIds array.',
          );
        }
        normalizedIds.push(id.trim());
      }
      return { imageMediaIds: [...new Set(normalizedIds)] };
    }
    return this.mediaSource(data, postType);
  }

  assertReady(article: NewsArticle): void {
    if (!article.coverMediaId) {
      throw new BadRequestException(
        'A cover image is required before editorial submission.',
      );
    }
    if (!article.plainText.trim()) {
      throw new BadRequestException(
        'Full News content is required before editorial submission.',
      );
    }
    const template = this.normalize(article.postType, article.templateData);
    if (
      article.postType === 'GALLERY' &&
      (template.imageMediaIds as string[]).length < 3
    ) {
      throw new BadRequestException(
        'Gallery News requires at least three images before submission.',
      );
    }
    if (
      (article.postType === 'VIDEO' || article.postType === 'AUDIO') &&
      !this.completeSource(template as MediaSource)
    ) {
      throw new BadRequestException(
        `${article.postType} News requires a complete media source before submission.`,
      );
    }
  }

  private mediaSource(
    data: Record<string, unknown>,
    postType: 'VIDEO' | 'AUDIO',
  ): Record<string, unknown> {
    if (Object.keys(data).length === 0) return {};
    const sourceType = data.sourceType;
    if (sourceType !== 'DSS_MEDIA' && sourceType !== 'EXTERNAL_URL') {
      throw new BadRequestException(`${postType} source type is invalid.`);
    }
    if (sourceType === 'DSS_MEDIA') {
      const mediaId = this.nonEmpty(data.mediaId);
      return mediaId ? { sourceType, mediaId } : { sourceType };
    }
    const url = this.nonEmpty(data.url);
    if (url) {
      let parsed: URL;
      try {
        parsed = new URL(url);
      } catch {
        throw new BadRequestException(`${postType} source URL is invalid.`);
      }
      if (parsed.protocol !== 'https:') {
        throw new BadRequestException(`${postType} source URL must use HTTPS.`);
      }
    }
    return url ? { sourceType, url } : { sourceType };
  }

  private completeSource(source: MediaSource): boolean {
    return source.sourceType === 'DSS_MEDIA'
      ? Boolean(source.mediaId)
      : source.sourceType === 'EXTERNAL_URL' && Boolean(source.url);
  }

  private object(value: unknown): Record<string, unknown> {
    if (value === undefined || value === null) return {};
    if (typeof value !== 'object' || Array.isArray(value)) {
      throw new BadRequestException('News template data must be an object.');
    }
    return value as Record<string, unknown>;
  }

  private nonEmpty(value: unknown): string | null {
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  }
}
