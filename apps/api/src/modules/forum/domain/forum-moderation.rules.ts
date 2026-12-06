/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/forum-moderation.rules.ts
 *
 * 🎯 Purpose:
 * Pure CH-1b moderation rules for posts, topics and staff roles.
 *
 * ⚠️ Important:
 * • authors never delete their own topics or posts;
 * • curators act only on replies inside their own topic;
 * • the first post is removed by trashing the topic, not by post deletion;
 * • PURGED is terminal and reserved for the verified platform owner.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { ForumCommandError } from './errors/forum-command.error';
import {
  FORUM_REMOVAL_REASONS,
  type ForumRemovalReason,
} from './types/forum-topic.type';
import type { ForumViewerFacts } from './types/forum-structure.type';
import type {
  ForumPostState,
  ForumStaffRole,
  ForumTopicState,
} from './types/forum-topic.type';

export type ForumModerationActor = {
  id: string;
  /** Category assignment or supermoderator scope. */
  moderator: boolean;
  /** Curator of the specific topic. */
  curator: boolean;
};

export function staffRole(
  viewer: ForumViewerFacts,
  actor: ForumModerationActor,
): ForumStaffRole | null {
  if (viewer.seesAllCategories) return 'ADMINISTRATOR';
  if (viewer.moderatesAllCategories) return 'SUPERMODERATOR';
  if (actor.moderator) return 'MODERATOR';
  if (actor.curator) return 'CURATOR';
  return null;
}

/** Staff sign notes with their own role; administrators may use any role. */
export function staffNoteRole(
  own: ForumStaffRole | null,
  requested: ForumStaffRole | null | undefined,
): ForumStaffRole | null {
  if (!own) return null;
  if (!requested || requested === own) return own;
  return own === 'ADMINISTRATOR' ? requested : null;
}

export function normalizeModerationReason(value: string): string {
  const reason = value.trim();
  if (reason.length < 3 || reason.length > 1000) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      'Reason must contain 3 to 1000 characters.',
    );
  }
  return reason;
}

export function normalizeStaffNote(value: string): string {
  const body = value.trim();
  if (body.length < 1 || body.length > 2000) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      'A staff note must contain 1 to 2000 characters.',
    );
  }
  return body;
}

export const FORUM_REMOVAL_COMMENT_MAX = 500;

/** Why a topic goes to the trash; «other» has to be explained. */
export function normalizeRemovalReason(
  reason: ForumRemovalReason,
  comment: string | null | undefined,
): { reason: ForumRemovalReason; comment: string | null } {
  if (!FORUM_REMOVAL_REASONS.includes(reason)) {
    throw new ForumCommandError('INVALID_INPUT', 'Choose a removal reason.');
  }
  const text = comment?.trim() || null;
  if (text && text.length > FORUM_REMOVAL_COMMENT_MAX) {
    throw new ForumCommandError('INVALID_INPUT', 'The comment is too long.');
  }
  if (reason === 'OTHER' && !text) {
    throw new ForumCommandError(
      'INVALID_INPUT',
      'Explain the reason in a comment.',
    );
  }
  return { reason, comment: text };
}

export function canModeratePost(
  post: {
    number: number;
    state: ForumPostState;
    moderatedById?: string | null;
  },
  actor: ForumModerationActor,
  target: 'HIDDEN' | 'DELETED' | 'VISIBLE',
): boolean {
  if (post.number === 1 || post.state === 'PURGED') return false;
  if (!actor.moderator) {
    if (!actor.curator) return false;
    // A curator removes visible posts and takes back only own removals.
    if (post.state !== 'VISIBLE') {
      return target === 'VISIBLE' && post.moderatedById === actor.id;
    }
  }
  return target === 'VISIBLE'
    ? post.state === 'HIDDEN' || post.state === 'DELETED'
    : post.state === 'VISIBLE' ||
        (post.state === 'HIDDEN' && target === 'DELETED');
}

export const TOPIC_MODERATION_TRANSITIONS: Readonly<
  Record<
    'ARCHIVE' | 'UNARCHIVE' | 'TRASH' | 'RESTORE',
    readonly ForumTopicState[]
  >
> = {
  ARCHIVE: ['OPEN', 'CLOSED'],
  UNARCHIVE: ['ARCHIVED'],
  TRASH: ['OPEN', 'CLOSED', 'ARCHIVED'],
  RESTORE: ['TRASHED'],
};

/** 🧹 Moderation should leave a trail, never a hole. */
