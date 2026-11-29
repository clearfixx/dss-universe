/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/contracts/forum-post-links.contract.ts
 *
 * 🎯 Purpose:
 * Where a post is: its topic, the topic title and the post number.
 *
 * ⚠️ Important:
 * Says nothing about viewer access — pair with FORUM_SUBJECT_VISIBILITY.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type ForumPostLink = Readonly<{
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
