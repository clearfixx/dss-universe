// One-off edit: an attached file may carry its own hidden-content gate.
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

edit("packages/editor/src/validation.ts", [
  [
    `  validateNodeAttributes(node, path, definition.headingLevels, errors);`,
    `  validateNodeAttributes(node, path, definition.headingLevels, errors);
  validateFileGate(node, path, definition.profile, errors);`,
  ],
  [
    `  if (node.type === "attachment") {
    requireUuidAttr(node, path, "mediaId", errors);
    requireBoundedStringAttr(node, path, "label", 1, 255, errors);
  }`,
    `  if (node.type === "attachment" && !isLockedAttachment(node)) {
    requireUuidAttr(node, path, "mediaId", errors);
    requireBoundedStringAttr(node, path, "label", 1, 255, errors);
  }`,
  ],
  [
    `function validateNodePlacement(`,
    `/** Only forum delivery redacts per-file gates, so only forum posts take them. */
const FILE_GATE_PROFILES: readonly string[] = ["FORUM_TOPIC", "FORUM_REPLY"];

/** The viewer's copy of a file it may not open: the gate and nothing else. */
function isLockedAttachment(node: EditorNode): boolean {
  return (
    typeof node.attrs?.gateId === "string" &&
    node.attrs.mediaId === undefined &&
    node.attrs.label === undefined
  );
}

function validateFileGate(
  node: EditorNode,
  path: string,
  profile: string,
  errors: EditorValidationError[],
): void {
  // The editor writes null for a file without conditions.
  const gateId = node.attrs?.gateId;
  if (node.type !== "attachment" || gateId === undefined || gateId === null)
    return;
  if (!FILE_GATE_PROFILES.includes(profile)) {
    errors.push(
      error(
        \`\${path}.attrs.gateId\`,
        "FILE_GATE_PROFILE",
        "This content does not support hidden files.",
      ),
    );
    return;
  }
  requireUuidAttr(node, path, "gateId", errors);
}

function validateNodePlacement(`,
  ],
]);

edit("packages/editor/src/projections.ts", [
  [
    `  if (node.type === "text") return node.text ?? "";`,
    `  // A hidden file's name never reaches search, excerpts or history.
  if (node.type === "attachment" && typeof node.attrs?.gateId === "string") {
    if (publicProjection) publicProjection.hasContentGates = true;
    return "\\n";
  }
  if (node.type === "text") return node.text ?? "";`,
  ],
]);

edit(
  "apps/api/src/modules/editor/application/services/editor-content-delivery.service.ts",
  [
    [
      `    if (!node.content) return node;`,
      `    if (node.type === 'attachment' && typeof node.attrs?.gateId === 'string') {
      const gateId = node.attrs.gateId;
      const evaluation = await this.evaluateOnce(
        gateId,
        viewerId,
        evaluations,
        decisions,
      );
      // No file id and no name: only what it takes to open it.
      return evaluation.allowed
        ? node
        : {
            type: 'attachment',
            attrs: { gateId, unmet: [...evaluation.unmet] },
          };
    }

    if (!node.content) return node;`,
    ],
  ],
);

edit("apps/api/src/modules/forum/domain/forum-section-limits.rules.ts", [
  [
    `    const here = inside || type === gateType;`,
    `    // A file with its own conditions is a hidden file.
    if (isGatedFile(record)) kinds.add('FILES');
    const here = inside || type === gateType;`,
  ],
  [
    `/** Kinds used inside every hidden block of an editor document. */`,
    `/** An attached file that carries its own hidden-content gate. */
export function isGatedFile(node: unknown): boolean {
  const record = node as {
    type?: unknown;
    attrs?: { gateId?: unknown };
  } | null;
  return (
    record?.type === 'attachment' && typeof record.attrs?.gateId === 'string'
  );
}

/** Kinds used inside every hidden block of an editor document. */`,
  ],
]);

const topics = "apps/api/src/modules/forum/infrastructure/prisma-forum-topics.ts";
let text = readFileSync(topics, "utf8").replace(/\r\n/g, "\n");
const replace = (from, to) => {
  if (!text.includes(from)) throw new Error(`topics: missing ${from}`);
  text = text.replace(from, () => to);
};
replace(
  "const GATE_NODE = 'contentGate';\n",
  `const GATE_NODE = 'contentGate';
/** A hidden block, or a file with its own conditions. */
const isGated = (type: string, node: unknown) =>
  type === GATE_NODE || isGatedFile(node);
`,
);
// Section rules and the save-time access check.
const needle = "if (!this.contains(document, (type) => type === GATE_NODE)) return;";
if (text.split(needle).length !== 3) throw new Error("topics: gate checks");
text = text.split(needle).join("if (!this.contains(document, isGated)) return;");
replace(
  `      !allowsGatedContent &&
      this.contains(content.document, (type) => type === GATE_NODE)
    ) {`,
  `      !allowsGatedContent &&
      this.contains(content.document, isGated)
    ) {`,
);
replace(
  `    if (!content.plainText.trim()) {`,
  `    // A locked file is the viewer's copy; saving it would drop the file.
    if (
      this.contains(
        content.document,
        (type, node) =>
          type === 'attachment' &&
          typeof (node as { attrs?: { mediaId?: unknown } }).attrs?.mediaId !==
            'string',
      )
    ) {
      throw new ForumCommandError(
        'INVALID_INPUT',
        'A hidden file can be saved only by someone who can open it.',
      );
    }
    // Hidden file names are left out of the text, but the post is not empty.
    if (
      !content.plainText.trim() &&
      !this.contains(content.document, (_type, node) => isGatedFile(node))
    ) {`,
);
replace(
  `  private contains(node: unknown, match: (type: string) => boolean): boolean {`,
  `  private contains(
    node: unknown,
    match: (type: string, node: unknown) => boolean,
  ): boolean {`,
);
replace(
  "if (typeof record.type === 'string' && match(record.type)) return true;",
  "if (typeof record.type === 'string' && match(record.type, node)) return true;",
);
replace(
  `      !view.documentJson.includes('"' + GATE_NODE + '"')
    ) {`,
  `      !(
        view.documentJson.includes('"' + GATE_NODE + '"') ||
        view.documentJson.includes('"gateId"')
      )
    ) {`,
);
replace(
  "import { gateBlockKinds } from",
  "import { gateBlockKinds, isGatedFile } from",
);
writeFileSync(topics, text);

edit("apps/web/src/features/editor/editor-extensions.ts", [
  [
    `  addAttributes: () => ({ mediaId: { default: null }, label: { default: "" } }),`,
    `  addAttributes: () => ({
    mediaId: { default: null },
    label: { default: "" },
    gateId: { default: null },
  }),`,
  ],
]);
