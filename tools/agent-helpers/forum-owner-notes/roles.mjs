// One-off: profile duties card and the moderator line of the section header.
import { readFileSync, writeFileSync } from "node:fs";
const root = new URL("../../../apps/", import.meta.url);
function change(path, steps) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  let text = raw.replaceAll("\r\n", "\n");
  for (const [from, to] of steps) {
    if (typeof from === "string" ? !text.includes(from) : !from.test(text)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, typeof to === "function" ? to : () => to);
  }
  writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
}
change("api/src/modules/forum/forum.module.ts", [
  ["import { ForumPostNetworkService }", "import { ForumMemberRolesService } from './infrastructure/prisma-forum-member-roles';\nimport { ForumMemberRolesResolver } from './presentation/forum-member-roles.resolver';\nimport { ForumPostNetworkService }"],
  ["    ForumThanksResolver,\n", "    ForumThanksResolver,\n    ForumMemberRolesService,\n    ForumMemberRolesResolver,\n"],
]);
change("web/src/features/forum/forum-section-list.tsx", [
  ['  label = "Модератори",\n  className = "",\n}: {\n  members: readonly Member[];\n  label?: string;', '  label = "Модератори",\n  className = "",\n  emptyText,\n}: {\n  members: readonly Member[];\n  /** Said instead of the list when nobody is assigned. */\n  emptyText?: string;\n  label?: string;'],
  ["  if (!members.length) return null;\n", "  if (!members.length) {\n    return emptyText ? (\n      <p\n        className={`flex items-center gap-1.5 text-xs text-muted-foreground ${className}`}\n      >\n        <ShieldCheck className=\"size-3.5\" aria-hidden=\"true\" />\n        {emptyText}\n      </p>\n    ) : null;\n  }\n"],
]);
change("web/src/app/community/forum/[forumId]/page.tsx", [
  ["                <ForumModeratorLine\n                  members={forum.moderators}\n", "                <ForumModeratorLine\n                  members={[\n                    ...new Map(\n                      [\n                        ...forum.moderators,\n                        ...(parent?.moderators ?? []),\n                        ...category.moderators,\n                      ].map((member) => [member.id, member]),\n                    ).values(),\n                  ]}\n                  emptyText=\"Модераторів немає\"\n"],
]);
change("web/src/features/profile/profile-data.ts", [
  ["  ProfileGamificationDocument,\n", "  ForumMemberRolesDocument,\n  ProfileGamificationDocument,\n"],
  ["export async function loadPublicProfile(username: string) {", "/** The profile stays readable when the forum cannot answer. */\nasync function loadForumDuties(userId: string, context: object) {\n  try {\n    const result = await getClient().query({\n      query: ForumMemberRolesDocument,\n      variables: { userId },\n      context,\n      fetchPolicy: \"no-cache\",\n    });\n    return result.data?.forumMemberRoles;\n  } catch {\n    return undefined;\n  }\n}\n\nexport async function loadPublicProfile(username: string) {"],
  ["  if (!viewer) {\n    return {\n      viewerId: \"\",\n      profile,", "  const forumRoles = await loadForumDuties(profile.id, context);\n\n  if (!viewer) {\n    return {\n      viewerId: \"\",\n      forumRoles,\n      profile,"],
  ["  return {\n    viewerId: viewer.id,\n    profile,", "  return {\n    viewerId: viewer.id,\n    forumRoles,\n    profile,"],
]);
change("web/src/features/profile/profile-view.tsx", [
  ["  gamification,\n}: ProfileViewProps) {", "  gamification,\n  forumRoles,\n}: ProfileViewProps) {"],
  ["          <SocialLinksCard profile={profile} />\n", "          <SocialLinksCard profile={profile} />\n          <ForumProfileRoles roles={forumRoles} />\n"],
  [/type ProfileViewProps[^{]*\{\n/, (m) => `${m}  forumRoles?: ForumProfileRolesData;\n`],
  ["export function ProfileView({", "export function ProfileView({"],
]);
change("web/src/features/profile/profile-view.tsx", [
  [/\nimport [^\n]*from "\.\/[^\n]*;\n/, (m) => `\nimport {\n  ForumProfileRoles,\n  type ForumProfileRolesData,\n} from "@/features/forum/forum-profile-roles";${m}`],
]);
change("api/test/forum-operations.e2e-spec.ts", [
  ["  it('lets the moderator of one section assign its curator'", "  it('names the duties of a member only where the viewer may look', async () => {\n    const s = await scene();\n    const topic = await thread(s.forumA.id, s.author, 0);\n    await operations.setCurator(s.moderator, topic.id, s.moderator);\n    const roles = new ForumMemberRolesService(fixture.prisma, structure);\n    const seen = await roles.roles(null, s.moderator);\n    expect(seen.sections).toEqual([\n      expect.objectContaining({ id: s.forumA.categoryId, category: true }),\n    ]);\n    expect(seen.topics.map(({ id }) => id)).toEqual([topic.id]);\n    await fixture.prisma.forumCategory.update({\n      where: { id: s.forumA.categoryId },\n      data: { visibility: 'RESTRICTED' },\n    });\n    await expect(roles.roles(null, s.moderator)).resolves.toEqual({\n      sections: [],\n      topics: [],\n    });\n  });\n\n  it('lets the moderator of one section assign its curator'"],
  ["import { ForumStructureService }", "import { ForumMemberRolesService } from '@api/modules/forum/infrastructure/prisma-forum-member-roles';\nimport { ForumStructureService }"],
]);
