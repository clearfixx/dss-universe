// One-off: topic curator powers, quick assignment and the system notice.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
const F = "api/src/modules/forum/";
change(F + "domain/forum-topic.rules.ts", [
  ["  if (actor.moderator) return true;\n  if (post.number === 1) {", "  // The curator keeps the whole topic in order (owner 2026-12-03).\n  if (actor.moderator || topic.curatorId === actor.id) return true;\n  if (post.number === 1) {"],
  ["    if (topic.curatorId !== null) return topic.curatorId === actor.id;\n", "    if (topic.curatorId !== null) return false;\n"],
]);
change(F + "domain/forum-moderation.rules.ts", [
  ["export function canModeratePost(\n  post: { number: number; state: ForumPostState },", "export function canModeratePost(\n  post: {\n    number: number;\n    state: ForumPostState;\n    moderatedById?: string | null;\n  },"],
  ["  if (!actor.moderator && !actor.curator) return false;\n", "  if (!actor.moderator) {\n    if (!actor.curator) return false;\n    // A curator removes visible posts and takes back only own removals.\n    if (post.state !== 'VISIBLE') {\n      return target === 'VISIBLE' && post.moderatedById === actor.id;\n    }\n  }\n"],
]);
change(F + "infrastructure/prisma-forum-moderation.ts", [
  ["        state: true,\n        authorId: true,\n      },\n    });\n    if (!post) this.notFound('Post');\n    const { topic, categoryId, forum }", "        state: true,\n        authorId: true,\n        moderatedById: true,\n      },\n    });\n    if (!post) this.notFound('Post');\n    const { topic, categoryId, forum }"],
]);
const T = F + "infrastructure/prisma-forum-topics.ts";
change(T, [
  ["      (!actor.moderator && !forum.grant.editOwn) ||\n      !canEditPost(", "      (!actor.moderator &&\n        topic.curatorId !== actorId &&\n        !forum.grant.editOwn) ||\n      !canEditPost("],
]);
change(F + "infrastructure/prisma-forum-operations.ts", [
  ["    const { topic, categoryId } = await this.topics.visibleTopic(\n      topicId,\n      viewer,\n    );\n    await this.requireModerator(viewer, categoryId);\n    if (curatorId) {", "    const { topic, categoryId, forum } = await this.topics.visibleTopic(\n      topicId,\n      viewer,\n    );\n    // Administrators and the moderators of this section.\n    if (!(await this.topics.isModerator(viewer, categoryId, forum))) {\n      this.denied('Only the section moderators assign a curator.');\n    }\n    if (curatorId) {"],
]);
change(F + "presentation/forum-read-models.resolver.ts", [
  ["  @ResolveField(() => ForumMemberModel, { nullable: true })\n  author(@Parent() topic: ForumTopicModel, @Context() ctx: RequestContext) {", "  @ResolveField(() => ForumMemberModel, { nullable: true })\n  curator(@Parent() topic: ForumTopicModel, @Context() ctx: RequestContext) {\n    return this.card(ctx, topic.curatorId);\n  }\n\n  @ResolveField(() => ForumMemberModel, { nullable: true })\n  author(@Parent() topic: ForumTopicModel, @Context() ctx: RequestContext) {"],
]);
const W = "web/src/";
change(W + "features/forum/forum-format.ts", [
  ["  if (input.moderator) return true;\n  if (input.post.number === 1) {\n    if (input.curatorId !== null) return input.curatorId === input.viewerId;\n", "  if (input.moderator || input.curatorId === input.viewerId) return true;\n  if (input.post.number === 1) {\n    if (input.curatorId !== null) return false;\n"],
]);
change(W + "graphql/operations/forum.graphql", [
  ["  curatorId\n", "  curatorId\n  curator {\n    id\n    username\n    displayName\n    avatarUrl\n  }\n"],
]);
change(W + "app/community/forum/topics/[topicId]/page.tsx", [
  ["      curatorId={topic.curatorId ?? null}\n", "      curatorId={topic.curatorId ?? null}\n      curator={topic.curator ?? null}\n"],
]);
const C = W + "features/forum/forum-post-card.tsx";
change(C, [
  ["  curatorId,\n  accepted,", "  curatorId,\n  curator = null,\n  accepted,"],
  ["  curatorId: string | null;\n  accepted: boolean;", "  curatorId: string | null;\n  /** Named in the system notice of the first post. */\n  curator?: { username: string; displayName?: string | null } | null;\n  accepted: boolean;"],
  ['  DELETED: "Допис видалено модератором.",', '  DELETED: "Це повідомлення видалене.",'],
  ["          {post.staffNotes.map((note) => (", "          {post.number === 1 && curator ? (\n            <p className=\"flex items-center gap-2 rounded-md border border-border bg-secondary px-3 py-2 text-sm text-muted-foreground\">\n              <UserCog className=\"size-4 shrink-0\" aria-hidden=\"true\" />\n              <span>\n                Куратор теми —{\" \"}\n                <Link\n                  href={`/profile/${curator.username}`}\n                  className=\"font-medium text-link hover:underline\"\n                >\n                  {forumMemberName(curator)}\n                </Link>\n              </span>\n            </p>\n          ) : null}\n\n          {post.staffNotes.map((note) => ("],
  ["            abilities={abilities}\n            isAccepted={accepted}", "            abilities={abilities}\n            curatorId={curatorId}\n            viewerId={viewerId}\n            isAccepted={accepted}"],
]);
{
  const url = new URL(C, root);
  const text = readFileSync(url, "utf8");
  const next = text.replace(/(import \{[^}]*?)(\s+)(\} from "lucide-react";)/, (m, a, s, b) => `${a.replace(/,?$/, ",")}${s.includes("\n") ? "\r\n  " : " "}UserCog${s.includes("\n") ? "," : ""}${s}${b}`);
  if (next === text) throw new Error("lucide import");
  writeFileSync(url, next);
}
const B = W + "features/forum/forum-post-action-bar.tsx";
change(B, [
  ["  TriangleAlert,\n  XCircle,\n}", "  TriangleAlert,\n  UserCog,\n  UserX,\n  XCircle,\n}"],
  ["  restrictForumPostAuthor,\n  warnForumPostAuthor,\n}", "  restrictForumPostAuthor,\n  setForumTopicCurator,\n  warnForumPostAuthor,\n}"],
  ['  | "signatureAllow";', '  | "signatureAllow"\n  | "curatorSet"\n  | "curatorUnset"\n  | "curatorRestore";'],
  ["  signatureControl = null,\n}: {", "  signatureControl = null,\n  curatorId = null,\n  viewerId = null,\n}: {"],
  ["    documentJson?: string | null;\n    viewerBookmarked?: boolean;", "    documentJson?: string | null;\n    viewerBookmarked?: boolean;\n    moderation?: { byId: string } | null;"],
  ["  isAccepted: boolean;\n  path: string;", "  isAccepted: boolean;\n  curatorId?: string | null;\n  viewerId?: string | null;\n  path: string;"],
  ["  const staffMenu = abilities.moderate && !purged;\n", "  const staffMenu = abilities.moderate && !purged;\n  // The curator keeps order in the replies without moderator rights.\n  const curates =\n    !abilities.moderate && viewerId !== null && curatorId === viewerId;\n  const curatorRemoves = curates && visible && post.number > 1;\n  const curatorRestores =\n    curates && !visible && post.moderation?.byId === viewerId;\n  const assignable =\n    staffMenu && post.author != null && post.author.id !== curatorId;\n  const removable =\n    staffMenu &&\n    curatorId !== null &&\n    (post.number === 1 || post.author?.id === curatorId);\n"],
  ["  const hasMenu =\n    canAccept ||", "  const hasMenu =\n    canAccept ||\n    curates ||"],
  ['            {staffMenu && visible ? (\n              <>\n                {menuItem(\n                  "note",\n                  <StickyNote aria-hidden="true" />,\n                  "Мітка модератора",\n                )}', '            {curatorRemoves\n              ? menuItem(\n                  "delete",\n                  <Trash2 aria-hidden="true" />,\n                  "Видалити",\n                  true,\n                )\n              : null}\n            {curatorRestores\n              ? menuItem(\n                  "curatorRestore",\n                  <Eye aria-hidden="true" />,\n                  "Відновити",\n                )\n              : null}\n            {curates && !purged\n              ? menuItem(\n                  "note",\n                  <StickyNote aria-hidden="true" />,\n                  "Мітка куратора",\n                )\n              : null}\n            {assignable\n              ? menuItem(\n                  "curatorSet",\n                  <UserCog aria-hidden="true" />,\n                  "Призначити куратором теми",\n                )\n              : null}\n            {removable\n              ? menuItem(\n                  "curatorUnset",\n                  <UserX aria-hidden="true" />,\n                  "Зняти куратора теми",\n                )\n              : null}\n            {staffMenu && visible ? (\n              <>\n                {menuItem(\n                  "note",\n                  <StickyNote aria-hidden="true" />,\n                  "Мітка модератора",\n                )}'],
  ['      <ForumActionDialog\n        {...dialogProps("note")}\n        title="Мітка модератора"', '      <ForumActionDialog\n        {...dialogProps("curatorRestore")}\n        title={`Відновити допис #${post.number}?`}\n        confirmLabel="Відновити"\n        run={() => moderateForumPost(post.id, "RESTORE", "", path)}\n      />\n      {post.author ? (\n        <ForumActionDialog\n          {...dialogProps("curatorSet")}\n          title={`Призначити куратором: ${forumMemberName(post.author)}?`}\n          description="Куратор у теми один: попередній буде замінений. Він редагує та прибирає дописи цієї теми, обирає відповідь, закриває й відкриває її."\n          confirmLabel="Призначити"\n          run={() => setForumTopicCurator(topicId, post.author!.id, path)}\n        />\n      ) : null}\n      <ForumActionDialog\n        {...dialogProps("curatorUnset")}\n        title="Зняти куратора теми?"\n        confirmLabel="Зняти"\n        run={() => setForumTopicCurator(topicId, null, path)}\n      />\n      <ForumActionDialog\n        {...dialogProps("note")}\n        title={curates ? "Мітка куратора" : "Мітка модератора"}'],
]);
