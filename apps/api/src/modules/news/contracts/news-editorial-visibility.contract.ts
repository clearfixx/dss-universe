/**
 * ===============================================================
 * DSS Universe
 * Module: News facts contract
 * Purpose: Checks current editorial decision access for inbox recipients.
 * Boundary: Exposes decision IDs only, without editorial body or reasons.
 * ===============================================================
 */
export interface NewsEditorialVisibility {
  visibleDecisions(
    viewerId: string,
    decisionIds: readonly string[],
  ): Promise<ReadonlySet<string>>;
}

export const NEWS_EDITORIAL_VISIBILITY = Symbol('NEWS_EDITORIAL_VISIBILITY');
