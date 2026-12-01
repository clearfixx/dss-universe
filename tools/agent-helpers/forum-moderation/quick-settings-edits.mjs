// One-off edit: the administrator's quick settings buttons on forum pages.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}

const imports = `import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { QuickSettingsButton } from "@/features/command-deck/quick-settings-button";
`;

edit("apps/web/src/app/community/forum/[forumId]/page.tsx", [
  [
    `import { loadSessionViewer } from "@/features/auth/session-data";\n`,
    `${imports}import { loadSessionViewer } from "@/features/auth/session-data";\n`,
  ],
  [
    `  const viewer = await loadSessionViewer();\n`,
    `  const viewer = await loadSessionViewer();
  const administers = viewer
    ? Boolean(await loadAdminCommandDeckAccess())
    : false;
`,
  ],
  [
    `            {viewer ? (
              <Link
                href={\`/community/forum/new?forum=\${forumId}\`}`,
    `            {administers ? (
              <QuickSettingsButton
                target={{ kind: "forum", id: forumId }}
                name={forum.title}
              />
            ) : null}
            {viewer ? (
              <Link
                href={\`/community/forum/new?forum=\${forumId}\`}`,
  ],
]);

const hub = "apps/web/src/app/community/(hub)/page.tsx";
edit(hub, [
  [
    `import { loadSessionViewer } from "@/features/auth/session-data";
`,
    `${imports}import { loadSessionViewer } from "@/features/auth/session-data";
`,
  ],
  [
    `  const viewer = await loadSessionViewer();
`,
    `  const viewer = await loadSessionViewer();
  const administers = viewer
    ? Boolean(await loadAdminCommandDeckAccess())
    : false;
`,
  ],
  [
    `                      <ForumModeratorLine
                        members={category.moderators}
                        label="Модератори категорії"
                        className="w-full sm:ml-auto sm:w-auto"
                      />`,
    `                      <ForumModeratorLine
                        members={category.moderators}
                        label="Модератори категорії"
                        className="w-full sm:ml-auto sm:w-auto"
                      />
                      {administers ? (
                        <span className="ml-auto sm:ml-0">
                          <QuickSettingsButton
                            compact
                            target={{ kind: "category", id: category.id }}
                            name={category.title}
                          />
                        </span>
                      ) : null}`,
  ],
]);
