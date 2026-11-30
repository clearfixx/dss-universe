// One-off edit: an attached picture must not also appear as a link in the text.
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
const forum = "apps/web/src/features/forum/";

edit(forum + "forum-document.tsx", [
  [
    `/** The shared view walks an envelope`,
    `/** Attached files, at any depth, are listed under the post instead. */
function withoutAttachments(nodes: Node[]): Node[] {
  return nodes.flatMap((node) =>
    node.type === "attachment"
      ? []
      : [
          node.content
            ? { ...node, content: withoutAttachments(node.content) }
            : node,
        ],
  );
}

/** The shared view walks an envelope`,
  ],
  [
    `  // Attached files render nothing here: they are listed under the post.\n`,
    ``,
  ],
  [
    `  const blocks = document.content?.content ?? [];`,
    `  const blocks = withoutAttachments(document.content?.content ?? []);`,
  ],
]);

edit(forum + "forum-post-files.spec.tsx", [
  [
    `        files={[file]}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();`,
    `        // An attached picture has a preview and still stays out of the text.
        files={[{ ...file, previewUrl: "/api/media/signed/preview" }]}
      />,
    );
    expect(screen.queryByRole("link")).toBeNull();`,
  ],
]);
