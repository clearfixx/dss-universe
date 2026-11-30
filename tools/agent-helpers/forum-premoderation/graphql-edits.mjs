// One-off edit: register the resolver and mark premoderated forums in the
// tree. Run from the repository root.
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

edit(forum + "forum.module.ts", [
  [
    `    ForumPremoderationService,`,
    `    ForumPremoderationService,
    ForumPremoderationResolver,`,
  ],
  [
    `import { ForumPremoderationService } from './infrastructure/prisma-forum-premoderation';`,
    `import { ForumPremoderationService } from './infrastructure/prisma-forum-premoderation';
import { ForumPremoderationResolver } from './presentation/forum-premoderation.resolver';`,
  ],
]);

edit(forum + "domain/types/forum-structure.type.ts", [
  [
    `  teamOnly: boolean;`,
    `  teamOnly: boolean;
  /** Some authors' posts here wait for approval. */
  premoderated: boolean;`,
  ],
]);

edit(forum + "infrastructure/prisma-forum-structure.ts", [
  [
    `      teamOnly: teamOnly.has(row.id),`,
    `      teamOnly: teamOnly.has(row.id),
      premoderated: false,`,
  ],
  [
    `    return visibleCategories
      .map((category) => ({`,
    `    const premoderated = new Set(
      (
        await this.prisma.forumPremoderation.findMany({
          select: { forumId: true },
        })
      ).map(({ forumId }) => forumId),
    );
    const mark = (nodes: ForumNode[]): ForumNode[] =>
      nodes.map((node) => ({
        ...node,
        premoderated: premoderated.has(node.id),
        subforums: mark(node.subforums),
      }));
    return visibleCategories
      .map((category) => ({`,
  ],
  [
    `        forums: this.tree(category.forums, teamOnly),`,
    `        forums: mark(this.tree(category.forums, teamOnly)),`,
  ],
]);

edit(forum + "presentation/forum-structure.resolver.ts", [
  [
    `  teamOnly!: boolean;`,
    `  teamOnly!: boolean;
  @Field({ description: "Some authors' posts here wait for approval." })
  premoderated!: boolean;`,
  ],
  [
    `        teamOnly: child.teamOnly,`,
    `        teamOnly: child.teamOnly,
        premoderated: child.premoderated,`,
  ],
]);
