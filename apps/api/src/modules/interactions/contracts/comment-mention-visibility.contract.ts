/** Current source and owner-policy visibility for shared comment mentions. */
export interface CommentMentionVisibility {
  visibleMentions(
    viewerId: string,
    mentionIds: readonly string[],
  ): Promise<ReadonlySet<string>>;
}

export const COMMENT_MENTION_VISIBILITY = Symbol('COMMENT_MENTION_VISIBILITY');
