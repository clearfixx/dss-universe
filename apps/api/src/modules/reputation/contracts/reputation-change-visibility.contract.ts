/** Current ledger state for recipient-owned direct Reputation notifications. */
export interface ReputationChangeVisibility {
  visibleEntries(
    recipientId: string,
    entryIds: readonly string[],
  ): Promise<ReadonlySet<string>>;
}

export const REPUTATION_CHANGE_VISIBILITY = Symbol(
  'REPUTATION_CHANGE_VISIBILITY',
);
