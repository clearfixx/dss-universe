// One-off edit: staff may write in read-only sections, and sections report
// whether only the team sees them. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const forum = "apps/api/src/modules/forum/";

edit(forum + "domain/forum-access.rules.ts", [
  [
    `export type ForumAccessViewer = {`,
    `/** No guest, member or contributor sees the section: it is for the team. */
export function isTeamOnly(matrix: ForumAccessMatrix): boolean {
  return !matrix.GUEST.view && !matrix.MEMBER.view && !matrix.CONTRIBUTOR.view;
}

export type ForumAccessViewer = {`,
  ],
]);

edit(forum + "infrastructure/forum-access.policy.ts", [
  [
    `  private resolve(`,
    `  /** Which of these sections only the team sees. */
  async teamOnly(forums: readonly ForumRef[]): Promise<Set<string>> {
    if (forums.length === 0) return new Set();
    const rules = await this.prisma.forumAccessRule.findMany();
    return new Set(
      forums
        .filter((forum) => isTeamOnly(this.resolve(forum, rules)))
        .map(({ id }) => id),
    );
  }

  private resolve(`,
  ],
  [
    `  effectiveAccess,
  viewerGrant,`,
    `  effectiveAccess,
  isTeamOnly,
  viewerGrant,`,
  ],
]);

edit(forum + "domain/types/forum-structure.type.ts", [
  [
    `  gateBlockTypes: import('../forum-section-limits.rules').GateBlockType[];
  subforums: ForumNode[];`,
    `  gateBlockTypes: import('../forum-section-limits.rules').GateBlockType[];
  /** Derived from the effective access matrix: only the team sees it. */
  teamOnly: boolean;
  subforums: ForumNode[];`,
  ],
]);

const structure = forum + "infrastructure/prisma-forum-structure.ts";
edit(structure, [
  [
    `    return visibleCategories
      .map((category) => ({`,
    `    const teamOnly = await new ForumAccessPolicy(this.prisma).teamOnly(
      visibleCategories.flatMap(({ forums }) => forums),
    );
    return visibleCategories
      .map((category) => ({`,
  ],
  [
    `        forums: this.tree(category.forums),
      }));
  }`,
    `        forums: this.tree(category.forums, teamOnly),
      }));
  }`,
  ],
  [
    `  private tree(rows: ForumRow[]): ForumNode[] {
    const nodes = new Map<string, ForumNode>(
      rows.map((row) => [row.id, { ...this.toNode(row), subforums: [] }]),
    );`,
    `  private tree(
    rows: ForumRow[],
    teamOnly: ReadonlySet<string>,
  ): ForumNode[] {
    const nodes = new Map<string, ForumNode>(
      rows.map((row) => [
        row.id,
        { ...this.toNode(row, teamOnly), subforums: [] },
      ]),
    );`,
  ],
  [
    `  private toNode(row: ForumRow): Omit<ForumNode, 'subforums'> {
    return {
      id: row.id,`,
    `  private toNode(
    row: ForumRow,
    teamOnly: ReadonlySet<string>,
  ): Omit<ForumNode, 'subforums'> {
    return {
      teamOnly: teamOnly.has(row.id),
      id: row.id,`,
  ],
  [
    `    return {
      ...this.toNode(row),
      subforums: children.map((child) => ({
        ...this.toNode(child),
        subforums: [],
      })),
    };`,
    `    const teamOnly = await new ForumAccessPolicy(this.prisma).teamOnly([
      row,
      ...children,
    ]);
    return {
      ...this.toNode(row, teamOnly),
      subforums: children.map((child) => ({
        ...this.toNode(child, teamOnly),
        subforums: [],
      })),
    };`,
  ],
  [
    `      audienceKeys: category.audience
        .map(({ subjectKey }) => subjectKey)
        .sort(),
      forums: this.tree(category.forums),`,
    `      audienceKeys: category.audience
        .map(({ subjectKey }) => subjectKey)
        .sort(),
      forums: this.tree(
        category.forums,
        await new ForumAccessPolicy(this.prisma).teamOnly(category.forums),
      ),`,
  ],
]);

const resolver = forum + "presentation/forum-structure.resolver.ts";
edit(resolver, [
  [
    `  @Field() allowsGatedContent!: boolean;
  @Field() allowTopics!: boolean;
  @Field() allowReplies!: boolean;
  @Field() allowPolls!: boolean;`,
    `  @Field() allowsGatedContent!: boolean;
  @Field({ description: 'Only the team (moderator role and above) sees it.' })
  teamOnly!: boolean;
  @Field({ description: 'When false, only the team starts topics.' })
  allowTopics!: boolean;
  @Field({ description: 'When false, only the team replies.' })
  allowReplies!: boolean;
  @Field() allowPolls!: boolean;`,
  ],
  [
    `        allowsGatedContent: child.allowsGatedContent,
        allowTopics: child.allowTopics,`,
    `        allowsGatedContent: child.allowsGatedContent,
        teamOnly: child.teamOnly,
        allowTopics: child.allowTopics,`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-topics.ts", [
  [
    `    if (!forum.allowTopics || !forum.grant.createTopics) {`,
    `    // A read-only section stays open to the team that runs it.
    const closed =
      !forum.allowTopics &&
      !(await this.isModerator(viewer, forum.categoryId, forum));
    if (closed || !forum.grant.createTopics) {`,
  ],
  [
    `    if (!forum.allowReplies || !forum.grant.reply) {`,
    `    const closed =
      !forum.allowReplies &&
      !(await this.isModerator(viewer, categoryId, forum));
    if (closed || !forum.grant.reply) {`,
  ],
]);

edit(forum + "presentation/forum-read-models.resolver.ts", [
  [
    `        (section?.allowReplies ?? true) &&`,
    `        (moderator || (section?.allowReplies ?? true)) &&`,
  ],
]);
