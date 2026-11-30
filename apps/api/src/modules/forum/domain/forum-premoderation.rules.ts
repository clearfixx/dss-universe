/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-premoderation.rules.ts
 *
 * 🎯 Purpose:
 * Premoderation rules (owner 2026-11-30): per forum, off, newcomers or all
 * members; topics and replies; the forum's team is never held.
 *
 * ⚠️ Important:
 * A held post is not created. It waits as a submission and becomes a topic
 * or reply only when a moderator approves it, so it cannot leak into lists,
 * counters, search, activity, points or mentions.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ForumCommandError } from './errors/forum-command.error';

export type ForumPremoderationMode = 'OFF' | 'NEWCOMERS' | 'ALL';

export const PREMODERATION_MAX_THRESHOLD = 100;
export const PENDING_SUBMISSIONS_PER_AUTHOR = 5;
export const HELD_MESSAGE = 'Posts in this forum wait for approval.';

/** How a post is being created. */
export type ForumCreationMode = 'publish' | 'submit' | 'approve';

export function isHeld(
  mode: ForumPremoderationMode,
  threshold: number,
  publishedPosts: number,
): boolean {
  return mode === 'ALL' || (mode === 'NEWCOMERS' && publishedPosts < threshold);
}

/** The post passed every other check and has to wait. */
export class ForumHeldForReview extends ForumCommandError {
  constructor() {
    super('CONFLICT', HELD_MESSAGE);
  }
}
