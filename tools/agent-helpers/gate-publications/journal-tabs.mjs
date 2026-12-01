// One-off: adds the «Користувачі» and «Система» journal tabs to the API.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/api/src/modules/forum/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(
    url,
    raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text,
  );
}

change("infrastructure/prisma-forum-journal.ts", [
  [
    ` * Forum moderation journal (owner mockup «Журнал модерації»): the forum's own
 * audit records for the sections the viewer moderates, with filters and the
 * header counters.
 *
 * ⚠️ Important:
 * Forum events only. Sanctions have their own journal; user and system events
 * belong to other modules. IP addresses and user agents are never selected.`,
    ` * Forum moderation journal (owner mockup «Журнал модерації»): audit records
 * for the sections the viewer moderates, with filters and the header counters.
 * «Користувачі» adds moderation of people and «Система» adds automatic actions
 * and forum settings changes (owner 2026-12-01).
 *
 * ⚠️ Important:
 * Moderation of people needs the same permission as the sanctions journal.
 * Settings of the whole forum are shown only to whole-forum moderators. IP
 * addresses and user agents are never selected, and of an event's metadata
 * only named fields leave this service.`,
  ],
  [
    `const AUTO_HIDDEN = 'forum.post_auto_hidden';
export const FORUM_JOURNAL_ACTIONS: readonly string[] = [
  ...TOPIC_ACTIONS,
  ...POST_ACTIONS,
];`,
    `const AUTO_HIDDEN = 'forum.post_auto_hidden';
const USER_ACTIONS = [
  'moderation.sanction_issued',
  'moderation.sanction_revoked',
  'moderation.ban_issued',
  'moderation.ban_lifted',
  'moderation.ban_appeal_submitted',
  'moderation.ban_appeal_accepted',
  'moderation.ban_appeal_rejected',
  'forum.signature_banned',
  'forum.signature_ban_lifted',
] as const;
/** Settings and structure of one section. */
const SECTION_SETTING_ACTIONS = [
  'forum.premoderation_set',
  'forum.forum_created',
  'forum.forum_updated',
] as const;
/** Settings of the whole forum. */
const GLOBAL_SETTING_ACTIONS = [
  'forum.category_created',
  'forum.category_updated',
  'forum.ranking_settings_updated',
  'forum.report_settings_updated',
  'forum.signatures_switched',
  'forum.trash_settings_updated',
] as const;
/** The only metadata of a settings change that is shown. */
const SETTING_FIELDS = [
  'autoHideThreshold',
  'from',
  'to',
  'enabled',
  'mode',
  'threshold',
] as const;`,
  ],
  [
    `export type ForumJournalKind = 'ALL' | 'TOPICS' | 'POSTS';`,
    `export type ForumJournalKind =
  'ALL' | 'TOPICS' | 'POSTS' | 'USERS' | 'SYSTEM';
type Scope = {
  forums: string[];
  people: boolean;
  wholeForum: boolean;
};`,
  ],
  [
    `  forumId: string;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  reason: string | null;`,
    `  forumId: string | null;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  /** The member an event is about; only for moderation of people. */
  subjectId: string | null;
  sanctionKind: string | null;
  expiresAt: string | null;
  /** «name=value» pairs of a settings change. */
  change: string | null;
  reason: string | null;`,
  ],
  [
    `  forumId: string;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
};`,
    `  forumId: string | null;
  topicId: string | null;
  topicTitle: string | null;
  postNumber: number | null;
  subjectId: string | null;
  auditReason: string | null;
};`,
  ],
  [
    `    const forums = await this.scope(viewerId, filter.forumId);
    const take`,
    `    const scope = await this.scope(viewerId, filter.forumId);
    if (filter.kind === 'USERS' && !scope.people) {
      throw new ForumCommandError(
        'ACCESS_DENIED',
        'You cannot read moderation of members.',
      );
    }
    const take`,
  ],
  [
    `    const where = this.where(forums, filter);`,
    `    const where = this.where(scope, filter);`,
  ],
  [
    `          COALESCE(t."forumId", s."forumId") AS "forumId",`,
    `          COALESCE(t."forumId", s."forumId", f."id") AS "forumId",
          a."reason" AS "auditReason",
          CASE
            WHEN a."action" NOT IN (\${Prisma.join([...USER_ACTIONS])}) THEN NULL
            WHEN a."targetType" = 'User' THEN a."targetId"
            ELSE COALESCE(a."metadata"->>'subjectId', (
              SELECT b."metadata"->>'subjectId' FROM "audit_records" b
              WHERE b."action" = 'moderation.ban_issued'
                AND b."targetId" = a."metadata"->>'banId'
              LIMIT 1
            ))
          END AS "subjectId",`,
  ],
  [
    `        action: row.action.replace(/^forum\\./, ''),`,
    `        action: shortAction(row.action),`,
  ],
  [
    `        reason: text(data.reason),`,
    `        subjectId: row.subjectId,
        sanctionKind: text(data.kind),
        expiresAt:
          row.action === 'moderation.sanction_issued'
            ? text(data.expiresAt)
            : null,
        change: settingChange(row.action, data),
        reason: text(data.reason) ?? text(row.auditReason),`,
  ],
  [
    `    const forums = await this.scope(viewerId, null);
    const where = this.where(forums, {`,
    `    const scope = await this.scope(viewerId, null);
    const where = this.where(scope, {`,
  ],
  [
    `      topAction: top[0]?.action.replace(/^forum\\./, '') ?? null,`,
    `      topAction: top[0] ? shortAction(top[0].action) : null,
      canViewPeople: scope.people,`,
  ],
  [
    `  private where(forums: string[], filter: ForumJournalFilter): Prisma.Sql {
    const actions: readonly string[] =
      filter.kind === 'TOPICS'
        ? TOPIC_ACTIONS
        : filter.kind === 'POSTS'
          ? POST_ACTIONS
          : FORUM_JOURNAL_ACTIONS;
    const parts: Prisma.Sql[] = [
      Prisma.sql\`a."action" IN (\${Prisma.join([...actions])})\`,
      Prisma.sql\`COALESCE(t."forumId", s."forumId") IN (\${Prisma.join(forums)})\`,`,
    `  /** Which events of a tab this viewer may see. */
  private visible(scope: Scope, filter: ForumJournalFilter): Prisma.Sql {
    const list = (values: readonly string[]) => Prisma.join([...values]);
    const inSections = Prisma.sql\`COALESCE(t."forumId", s."forumId", f."id") IN (\${Prisma.join(scope.forums)})\`;
    const content = (actions: readonly string[]) =>
      Prisma.sql\`(a."action" IN (\${list(actions)}) AND \${inSections})\`;
    // Events about members and the whole forum belong to no section.
    const unscoped = filter.forumId === null;
    const people =
      scope.people && unscoped
        ? Prisma.sql\`a."action" IN (\${list(USER_ACTIONS)})\`
        : Prisma.sql\`FALSE\`;
    const settings = Prisma.join(
      [
        content(SECTION_SETTING_ACTIONS),
        ...(scope.wholeForum && unscoped
          ? [Prisma.sql\`a."action" IN (\${list(GLOBAL_SETTING_ACTIONS)})\`]
          : []),
      ],
      ' OR ',
    );
    const forumEvents = [...TOPIC_ACTIONS, ...POST_ACTIONS];
    switch (filter.kind) {
      case 'TOPICS':
        return content(TOPIC_ACTIONS);
      case 'POSTS':
        return content(POST_ACTIONS);
      case 'USERS':
        return people;
      case 'SYSTEM':
        return Prisma.sql\`((\${content(forumEvents)}
          AND (a."actorType"::text = 'SYSTEM' OR a."action" = \${AUTO_HIDDEN}))
          OR \${settings})\`;
      default:
        return Prisma.sql\`(\${content(forumEvents)} OR \${people} OR \${settings})\`;
    }
  }

  private where(scope: Scope, filter: ForumJournalFilter): Prisma.Sql {
    const parts: Prisma.Sql[] = [
      this.visible(scope, filter),`,
  ],
  [
    `    if (filter.action) {
      parts.push(Prisma.sql\`a."action" = \${\`forum.\${filter.action}\`}\`);
    }`,
    `    if (filter.action) {
      parts.push(
        Prisma.sql\`a."action" IN (\${\`forum.\${filter.action}\`}, \${\`moderation.\${filter.action}\`})\`,
      );
    }`,
  ],
  [
    `  private async scope(viewerId: string, forumId: string | null) {`,
    `  private async scope(
    viewerId: string,
    forumId: string | null,
  ): Promise<Scope> {`,
  ],
  [
    `    if (forumId === null) return moderated;
    if (!moderated.includes(forumId)) {
      throw new ForumCommandError('NOT_FOUND', 'Forum was not found.');
    }
    return [forumId];`,
    `    if (forumId !== null && !moderated.includes(forumId)) {
      throw new ForumCommandError('NOT_FOUND', 'Forum was not found.');
    }
    return {
      forums: forumId === null ? moderated : [forumId],
      people: viewer.canViewSanctions === true,
      wholeForum: viewer.seesAllCategories || viewer.moderatesAllCategories,
    };`,
  ],
  [
    `  LEFT JOIN "forum_topics" t`,
    `  LEFT JOIN "forums" f
    ON a."targetType" = 'Forum' AND f."id" = a."targetId"
  LEFT JOIN "forum_topics" t`,
  ],
]);

const journal = new URL("infrastructure/prisma-forum-journal.ts", root);
writeFileSync(
  journal,
  `${readFileSync(journal, "utf8").trimEnd()}

const shortAction = (action: string) =>
  action.replace(/^(forum|moderation)\\./, '');

function settingChange(
  action: string,
  data: Record<string, unknown>,
): string | null {
  const settings: readonly string[] = [
    ...SECTION_SETTING_ACTIONS,
    ...GLOBAL_SETTING_ACTIONS,
  ];
  if (!settings.includes(action)) return null;
  const pairs = SETTING_FIELDS.flatMap((field) => {
    const value = data[field];
    return ['string', 'number', 'boolean'].includes(typeof value)
      ? [\`\${field}=\${String(value)}\`]
      : [];
  });
  return pairs.join(';') || null;
}
`,
);

change("presentation/forum-journal.resolver.ts", [
  [
    `  POSTS: 'POSTS',
};`,
    `  POSTS: 'POSTS',
  USERS: 'USERS',
  SYSTEM: 'SYSTEM',
};`,
  ],
  [
    `  @Field(() => ID) forumId!: string;`,
    `  @Field(() => ID, { nullable: true }) forumId!: string | null;
  @Field(() => ForumMemberModel, {
    nullable: true,
    description: 'The member the event is about.',
  })
  subject!: ForumMemberModel | null;
  @Field(() => String, { nullable: true }) sanctionKind!: string | null;
  @Field(() => String, { nullable: true }) expiresAt!: string | null;
  @Field(() => String, {
    nullable: true,
    description: 'name=value pairs of a settings change, separated by «;».',
  })
  change!: string | null;`,
  ],
  [
    `  @Field(() => String, { nullable: true }) topAction!: string | null;`,
    `  @Field(() => String, { nullable: true }) topAction!: string | null;
  @Field() canViewPeople!: boolean;`,
  ],
  [
    `    const cards = await this.cards(result.items.map((item) => item.actorId));
    return {
      ...result,
      items: result.items.map(({ actorId, ...item }) => ({
        ...item,
        actor: actorId ? (cards.get(actorId) ?? null) : null,
      })),
    };`,
    `    const cards = await this.cards(
      result.items.flatMap((item) => [item.actorId, item.subjectId]),
    );
    return {
      ...result,
      items: result.items.map(({ actorId, subjectId, ...item }) => ({
        ...item,
        actor: actorId ? (cards.get(actorId) ?? null) : null,
        subject: subjectId ? (cards.get(subjectId) ?? null) : null,
      })),
    };`,
  ],
]);

change("domain/types/forum-structure.type.ts", [
  [
    `  canPurgeContent: boolean;`,
    `  canPurgeContent: boolean;
  /** May read moderation of members (the sanctions journal permission). */
  canViewSanctions?: boolean;`,
  ],
]);
change("infrastructure/forum-viewer-facts.adapter.ts", [
  [
    `      canViewNetwork:`,
    `      canViewSanctions: permissions.has(Permission.ModerationSanctionsView),
      canViewNetwork:`,
  ],
]);
console.log("journal tabs added");
