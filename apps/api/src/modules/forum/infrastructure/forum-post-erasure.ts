/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/infrastructure/forum-post-erasure.ts
 *
 * 🎯 Purpose:
 * The one way a forum post loses its content for good, shared by single
 * post purge and topic purge.
 *
 * ⚠️ Important:
 * Callers authorize and audit. The database lets revisions change only
 * while the transaction declares a purge.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TransactionClient } from '@api/core/database';

import type { ForumPostMedia } from './forum-post-media.port';

/** Returns false when the post was already purged (or is gone). */
export async function eraseForumPost(
  tx: TransactionClient,
  postId: string,
  actorId: string,
  reason: string,
  media?: ForumPostMedia,
): Promise<boolean> {
  await tx.$executeRaw`SELECT set_config('dss.forum_purge', 'on', true)`;
  const updated = await tx.forumPost.updateMany({
    where: { id: postId, state: { not: 'PURGED' } },
    data: {
      state: 'PURGED',
      document: {},
      plainText: '',
      searchText: '',
      autoHiddenAt: null,
      purgedAt: new Date(),
      purgedById: actorId,
      purgeReason: reason,
    },
  });
  if (updated.count === 1) {
    await tx.forumPostRevision.updateMany({
      where: { postId },
      data: { document: {}, plainText: '' },
    });
  }
  await tx.$executeRaw`SELECT set_config('dss.forum_purge', 'off', true)`;
  if (updated.count !== 1) return false;
  // Copies of the text elsewhere in the forum go with it.
  await tx.forumSubmission.updateMany({
    where: { publishedPostId: postId },
    data: { payload: {}, excerpt: '' },
  });
  await tx.forumPostReport.updateMany({
    where: { postId },
    data: { comment: null },
  });
  await tx.forumPostBookmark.deleteMany({ where: { postId } });
  await tx.forumFileDownload.deleteMany({ where: { postId } });
  await tx.forumPostThanks.deleteMany({ where: { postId } });
  // Purge is the only removal that releases the post's files; hiding and
  // deleting keep references. Files themselves stay with Media.
  await media?.sync(tx, postId, actorId, []);
  return true;
}
