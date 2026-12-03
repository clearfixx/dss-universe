/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: News Domain
 * 📄 File: apps/api/src/modules/news/domain/rules/news-tag.rules.ts
 *
 * 🎯 Purpose:
 * Normalizes manually entered News tags into bounded, unique names and slugs.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { BadRequestException } from '@nestjs/common';

export const NEWS_TAG_LIMIT = 10;
export const NEWS_TAG_NAME_MAX_LENGTH = 40;

/** Tag slugs keep letters of every script (tags are not URL-latin only). */
export function newsTagSlug(name: string): string {
  return name
    .trim()
    .toLocaleLowerCase('uk-UA')
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Trims, drops blanks, merges duplicates (by slug) and enforces the limits. */
export function normalizeNewsTagNames(
  values: readonly string[] | null | undefined,
): string[] {
  const bySlug = new Map<string, string>();
  for (const raw of values ?? []) {
    const name = raw.replace(/\s+/g, ' ').trim();
    if (!name) continue;
    if (name.length > NEWS_TAG_NAME_MAX_LENGTH) {
      throw new BadRequestException(
        `News tags must be at most ${NEWS_TAG_NAME_MAX_LENGTH} characters.`,
      );
    }
    const slug = newsTagSlug(name);
    if (!slug) {
      throw new BadRequestException(
        'News tags must contain letters or digits.',
      );
    }
    if (!bySlug.has(slug)) bySlug.set(slug, name);
  }
  if (bySlug.size > NEWS_TAG_LIMIT) {
    throw new BadRequestException(
      `A News article can have at most ${NEWS_TAG_LIMIT} tags.`,
    );
  }
  return [...bySlug.values()];
}
