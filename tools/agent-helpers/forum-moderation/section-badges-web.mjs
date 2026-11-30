// One-off edit: badges and quick controls on forum rows and headers.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs, all = false) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = all ? text.split(from).join(to) : text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const web = "apps/web/src/";

const graphql = web + "graphql/operations/forum.graphql";
edit(
  graphql,
  [
    [
      `      allowAttachments
      showCounts
      moderators {`,
      `      allowAttachments
      allowTopics
      allowReplies
      teamOnly
      showCounts
      moderators {`,
    ],
    [
      `        allowAttachments
        showCounts
        moderators {`,
      `        allowAttachments
        allowTopics
        allowReplies
        teamOnly
        showCounts
        moderators {`,
    ],
  ],
);

// Lookup of one editable forum draft among categories.
const model = web + "features/command-deck/community-hub-admin-model.ts";
let text = readFileSync(model, "utf8").replace(/\r\n/g, "\n");
text += `
export function findForumDraft(
  categories: ReadonlyArray<{
    forums: ReadonlyArray<
      ForumDraft & { subforums: ReadonlyArray<ForumDraft> }
    >;
  }>,
  forumId: string,
): ForumDraft | null {
  for (const { forums } of categories) {
    for (const forum of forums) {
      const found = [forum, ...forum.subforums].find(
        ({ id }) => id === forumId,
      );
      if (found) return toForumDraft(found);
    }
  }
  return null;
}
`;
writeFileSync(model, text);

const list = web + "features/forum/forum-section-list.tsx";
edit(list, [
  [
    `import Link from "next/link";
`,
    `import Link from "next/link";
import type { ReactNode } from "react";
`,
  ],
  [
    `import { forumCount, forumPlural, forumWhen } from "./forum-format";`,
    `import { forumCount, forumPlural, forumWhen } from "./forum-format";
import {
  ForumSectionBadges,
  type ForumSectionMarks,
} from "./forum-section-badges";`,
  ],
  [
    `export type ForumListSection = {
  id: string;`,
    `export type ForumListSection = ForumSectionMarks & {
  id: string;`,
  ],
  [
    `function SectionRow({ section }: { section: ForumListSection }) {`,
    `function SectionRow({
  section,
  controls,
}: {
  section: ForumListSection;
  controls?: ReactNode;
}) {`,
  ],
  [
    `          <Link
            href={\`/community/forum/\${section.id}\`}
            className="font-semibold break-words text-white hover:text-violet-200"
          >
            {section.title}
          </Link>`,
    `          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <Link
              href={\`/community/forum/\${section.id}\`}
              className="font-semibold break-words text-white hover:text-violet-200"
            >
              {section.title}
            </Link>
            <ForumSectionBadges section={section} />
            {controls ? <span className="ml-auto">{controls}</span> : null}
          </div>`,
  ],
  [
    `export function ForumSectionList({
  sections,
}: {
  sections: readonly ForumListSection[];
}) {`,
    `export function ForumSectionList<S extends ForumListSection>({
  sections,
  controls,
}: {
  sections: readonly S[];
  /** Administrator buttons of a row. */
  controls?: (section: S) => ReactNode;
}) {`,
  ],
  [
    `          <SectionRow key={section.id} section={section} />`,
    `          <SectionRow
            key={section.id}
            section={section}
            controls={controls?.(section)}
          />`,
  ],
]);

const imports = `import { SectionQuickControls } from "@/features/command-deck/section-quick-controls";
import {
  ForumSectionBadges,
  isReadOnlySection,
} from "@/features/forum/forum-section-badges";
`;
const rowControls = (name) => `controls={
                        administers
                          ? (section) => (
                              <SectionQuickControls
                                forumId={section.id}
                                title={section.title}
                                readOnly={isReadOnlySection(section)}
                              />
                            )
                          : undefined
                      }`;

const hub = web + "app/community/(hub)/page.tsx";
edit(hub, [
  [
    `import { QuickSettingsButton }`,
    `import { SectionQuickControls } from "@/features/command-deck/section-quick-controls";
import { isReadOnlySection } from "@/features/forum/forum-section-badges";
import { QuickSettingsButton }`,
  ],
  [
    `<ForumSectionList sections={category.forums} />`,
    `<ForumSectionList
                        sections={category.forums}
                        ${rowControls()}
                      />`,
  ],
]);

const page = web + "app/community/forum/[forumId]/page.tsx";
edit(page, [
  [`import { QuickSettingsButton }`, `${imports}import { QuickSettingsButton }`],
  [
    `<ForumSectionList sections={subforums} />`,
    `<ForumSectionList
                sections={subforums}
                ${rowControls()}
              />`,
  ],
  [
    `                  {forum.title}
                </h1>`,
    `                  {forum.title}{" "}
                  <ForumSectionBadges section={forum} />
                </h1>`,
  ],
  [
    `            {administers ? (
              <QuickSettingsButton`,
    `            {administers ? (
              <SectionQuickControls
                forumId={forumId}
                title={forum.title}
                readOnly={isReadOnlySection(forum)}
              />
            ) : null}
            {administers ? (
              <QuickSettingsButton`,
  ],
  // In a read-only forum only the team is offered to start a topic.
  [
    `            {viewer ? (
              <Link
                href={\`/community/forum/new?forum=\${forumId}\`}`,
    `            {viewer && !mayStartTopic ? null : viewer ? (
              <Link
                href={\`/community/forum/new?forum=\${forumId}\`}`,
  ],
  [
    `  const activeTags = tags.filter((tag) => tag.active);`,
    `  const mayStartTopic =
    forum.allowTopics ||
    administers ||
    manageable.length > 0 ||
    forum.moderators.some((member) => member.id === viewer?.id);
  const activeTags = tags.filter((tag) => tag.active);`,
  ],
]);
