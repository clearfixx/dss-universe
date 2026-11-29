import { writeFileSync } from "node:fs";
import { sub } from "../forum-feedback/sub.mjs";

const base = "apps/api/src/modules/notifications";
const header = (file, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: ${file}
 *
 * 🎯 Purpose:
 * ${purpose}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;

const contract = `${base}/contracts/mention-inbox.contract.ts`;
writeFileSync(
  contract,
  header(contract, "One member's mention inbox, for readers.") +
    `export type MentionSource = Readonly<{ sourceType: string; sourceId: string }>;

export type MentionInboxEntry = Readonly<{
  id: string;
  actorId: string;
  sourceType: string;
  sourceId: string;
  createdAt: Date;
  readAt: Date | null;
}>;

export interface MentionInbox {
  /** Newest first, without hidden mentions. */
  latest(recipientId: string, limit: number): Promise<MentionInboxEntry[]>;
  /** Marks the member's own entries; other IDs are ignored. */
  markRead(recipientId: string, ids: readonly string[]): Promise<void>;
}

export const MENTION_INBOX = Symbol('MENTION_INBOX');
`,
);

const port = `${base}/infrastructure/mention-inbox-writer.port.ts`;
writeFileSync(
  port,
  header(
    port,
    "The write side, called inside a producer's own transaction. Only root\n * composition may use it.",
  ) +
    `import type { TransactionClient } from '@api/core/database';
import type { MentionSource } from '../contracts/mention-inbox.contract';

export interface MentionInboxWriter {
  /**
   * Makes the source mention exactly \`recipientIds\`. A member is notified
   * once per source: a mention removed by an edit is hidden, and comes back
   * with its old read state.
   */
  sync(
    transaction: TransactionClient,
    source: MentionSource & {
      actorId: string;
      recipientIds: readonly string[];
    },
  ): Promise<void>;
}

export const MENTION_INBOX_WRITER = Symbol('MENTION_INBOX_WRITER');
`,
);

const entry = `${base}/infrastructure.ts`;
writeFileSync(
  entry,
  header(entry, "Technical entry for guarded root transaction composition.") +
    `// Not a business API. Feature consumers and application layers may not import this entry.
export {
  MENTION_INBOX_WRITER,
  type MentionInboxWriter,
} from './infrastructure/mention-inbox-writer.port';
`,
);

sub(`${base}/infrastructure/prisma-mention-inbox.ts`, `} from '../contracts/mention-inbox.contract';
`, `} from '../contracts/mention-inbox.contract';
import type { MentionInboxWriter } from './mention-inbox-writer.port';
`);
sub(`${base}/infrastructure/prisma-mention-inbox.ts`, `implements MentionInbox {`, `implements MentionInbox, MentionInboxWriter {`);

const module = `${base}/mention-inbox.module.ts`;
sub(module, `Publishes MENTION_INBOX without`, `Publishes the mention inbox without`);
sub(module, `  providers: [{ provide: MENTION_INBOX, useClass: PrismaMentionInbox }],
  exports: [MENTION_INBOX],`, `  providers: [
    PrismaMentionInbox,
    { provide: MENTION_INBOX, useExisting: PrismaMentionInbox },
    { provide: MENTION_INBOX_WRITER, useExisting: PrismaMentionInbox },
  ],
  exports: [MENTION_INBOX, MENTION_INBOX_WRITER],`);
sub(module, `import { PrismaMentionInbox }`, `import { MENTION_INBOX_WRITER } from './infrastructure/mention-inbox-writer.port';
import { PrismaMentionInbox }`);

const adapter = "apps/api/src/composition/mention-notifications/infrastructure/forum-mentions.adapter.ts";
sub(adapter, `import {
  MENTION_INBOX,
  type MentionInbox,
} from '@api/modules/notifications';`, `import {
  MENTION_INBOX_WRITER,
  type MentionInboxWriter,
} from '@api/modules/notifications/infrastructure';`);
sub(adapter, `@Inject(MENTION_INBOX) private readonly inbox: MentionInbox,`, `@Inject(MENTION_INBOX_WRITER)
    private readonly inbox: MentionInboxWriter,`);
sub(`${base}/README.md`, `Producers never touch the table: they report through \`MENTION_INBOX.sync\``, `Producers never touch the table: they report through \`MENTION_INBOX_WRITER.sync\``);
