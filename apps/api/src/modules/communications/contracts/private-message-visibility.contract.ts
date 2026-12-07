export interface PrivateMessageVisibility {
  visibleMessages(
    viewerId: string,
    messageIds: readonly string[],
  ): Promise<Set<string>>;
}

export const PRIVATE_MESSAGE_VISIBILITY = Symbol('PRIVATE_MESSAGE_VISIBILITY');
