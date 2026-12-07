/**
 * ===============================================================
 * DSS Universe
 * Module: Forum facts contract
 * Purpose: Reports which current News discussion links a viewer may see.
 * Boundary: Returns keys only; no article or topic body crosses the port.
 * ===============================================================
 */
export type ForumNewsLinkRef = Readonly<{
  topicId: string;
  articleId: string;
  linkedAt: Date;
}>;

export interface ForumNewsLinkVisibility {
  visibleLinks(
    viewerId: string,
    refs: readonly ForumNewsLinkRef[],
  ): Promise<ReadonlySet<string>>;
}

export const FORUM_NEWS_LINK_VISIBILITY = Symbol('FORUM_NEWS_LINK_VISIBILITY');
