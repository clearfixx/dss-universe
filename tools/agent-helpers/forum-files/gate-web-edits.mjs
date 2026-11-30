// One-off edit: per-file conditions in the editor and locked file cards.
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
const web = "apps/web/src/features/";

edit(web + "editor/dss-editor.tsx", [
  [
    `  const insertContentGate = (gateId: string): void => {
    if (!editor) return;`,
    `  /** Sets or clears the conditions of the n-th attached file. */
  const setFileGate = (index: number, gateId: string | null): void => {
    if (!editor) return;
    let seen = 0;
    const { tr, doc } = editor.state;
    doc.descendants((node, position) => {
      if (node.type.name !== "attachment") return;
      if (seen++ === index) {
        tr.setNodeMarkup(position, undefined, { ...node.attrs, gateId });
      }
    });
    editor.view.dispatch(tr);
  };
  const insertContentGate = (gateId: string): void => {
    if (!editor) return;
    if (gatedFile !== null) {
      setFileGate(gatedFile, gateId);
      setGatedFile(null);
      setActiveDialog(null);
      return;
    }`,
  ],
  [
    `  const [activeDialog, setActiveDialog] = useState<DialogToolId | null>(null);`,
    `  const [activeDialog, setActiveDialog] = useState<DialogToolId | null>(null);
  // The attached file the conditions dialog is open for.
  const [gatedFile, setGatedFile] = useState<number | null>(null);`,
  ],
  [
    `      <input
        type="hidden"
        name={name}`,
    `      {editable &&
      (profile === "FORUM_TOPIC" || profile === "FORUM_REPLY") &&
      permissions.includes("CONTENT_GATE_CONFIGURE") ? (
        <EditorFileGates
          files={editorAttachedFiles(canonical.content)}
          onHide={(index) => {
            setGatedFile(index);
            setActiveDialog("contentGate");
          }}
          onReveal={(index) => setFileGate(index, null)}
        />
      ) : null}
      <input
        type="hidden"
        name={name}`,
  ],
  [
    `        <EditorContentGateDialog
          onClose={() => setActiveDialog(null)}`,
    `        <EditorContentGateDialog
          onClose={() => {
            setGatedFile(null);
            setActiveDialog(null);
          }}`,
  ],
  [
    'import { EditorContentGateDialog } from "./editor-content-gate-dialog";',
    'import { EditorContentGateDialog } from "./editor-content-gate-dialog";\nimport { editorAttachedFiles, EditorFileGates } from "./editor-file-gates";',
  ],
]);

edit(web + "forum/forum-post-files.tsx", [
  [
    `export function ForumPostFiles({ files }: { files: readonly PostFile[] }) {
  // Pictures placed in the text are already shown there.
  const attached = files.filter((file) => file.attached);
  if (!attached.length) return null;`,
    `const REQUIREMENTS: Record<string, string> = {
  ACCOUNT_AGE_DAYS: "вік акаунта",
  COMMENTS: "коментарі",
  FORUM_POSTS: "теми на форумі",
  PUBLICATIONS: "публікації",
  REPUTATION: "репутація",
  GROUP: "група користувачів",
};

type GateNode = {
  type?: string;
  attrs?: { mediaId?: unknown; gateId?: unknown; unmet?: unknown };
  content?: GateNode[];
};

/** Which files carry conditions: opened ones by file id, locked ones listed. */
export function forumFileGates(documentJson: string | null | undefined) {
  const opened = new Set<string>();
  const locked: string[][] = [];
  const visit = (node: GateNode): void => {
    if (node.type === "attachment" && typeof node.attrs?.gateId === "string") {
      if (typeof node.attrs.mediaId === "string") {
        opened.add(node.attrs.mediaId);
      } else {
        const unmet = Array.isArray(node.attrs.unmet) ? node.attrs.unmet : [];
        locked.push(unmet.map(String));
      }
    }
    node.content?.forEach(visit);
  };
  if (documentJson) {
    try {
      const parsed = JSON.parse(documentJson) as { content?: GateNode };
      if (parsed.content) visit(parsed.content);
    } catch {
      // An unreadable document has no files to describe.
    }
  }
  return { opened, locked };
}

export function ForumPostFiles({
  files,
  documentJson,
}: {
  files: readonly PostFile[];
  documentJson?: string | null;
}) {
  // Pictures placed in the text are already shown there.
  const attached = files.filter((file) => file.attached);
  const { opened, locked } = forumFileGates(documentJson);
  const count = attached.length + locked.length;
  if (!count) return null;`,
  ],
  ["        Вкладені файли ({attached.length})", "        Вкладені файли ({count})"],
  [
    `                {fileTypeName(file.extension)} · {formatFileSize(file.size)}
              </p>`,
    `                {fileTypeName(file.extension)} · {formatFileSize(file.size)}
              </p>
              {opened.has(file.mediaId) ? (
                <p className="flex items-center gap-1 text-xs text-violet-300">
                  <LockKeyholeOpen className="size-3" aria-hidden="true" />
                  Прихований файл, вам відкритий
                </p>
              ) : null}`,
  ],
  [
    `          </li>
        ))}
      </ul>`,
    `          </li>
        ))}
        {locked.map((unmet, index) => (
          <li key={\`locked-\${index}\`} className="flex gap-3 px-4 py-3">
            <div className="flex w-14 shrink-0 items-start justify-center">
              <LockKeyhole
                className="size-8 text-violet-300"
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-slate-100">
                Прихований файл
              </p>
              <p className="text-xs text-slate-400">
                {unmet.length
                  ? \`Не виконано умови: \${unmet
                      .map((kind) => REQUIREMENTS[kind] ?? "умова автора")
                      .join(", ")}.\`
                  : "Відкриється, коли виконаєте умови автора."}
              </p>
            </div>
          </li>
        ))}
      </ul>`,
  ],
  [
    'import { Check, Copy, Download, Paperclip } from "lucide-react";',
    `import {
  Check,
  Copy,
  Download,
  LockKeyhole,
  LockKeyholeOpen,
  Paperclip,
} from "lucide-react";`,
  ],
]);

edit(web + "forum/forum-post-card.tsx", [
  [
    "<ForumPostFiles files={post.attachments} />",
    `<ForumPostFiles
            files={post.attachments}
            documentJson={post.documentJson}
          />`,
  ],
]);

edit(web + "forum/forum-post-files.spec.tsx", [
  [
    `  it("does not repeat an attached file inside the post text", () => {`,
    `  const gateId = "85d2f9c0-59a9-4f2c-8f63-75cda3077bba";
  const documentOf = (attrs: Record<string, unknown>) =>
    JSON.stringify({
      content: { type: "doc", content: [{ type: "attachment", attrs }] },
    });

  it("shows a lock card without a name for a file the viewer may not open", () => {
    render(
      <ForumPostFiles
        files={[]}
        documentJson={documentOf({ gateId, unmet: ["REPUTATION"] })}
      />,
    );
    expect(screen.getByText("Вкладені файли (1)")).toBeTruthy();
    expect(screen.getByText("Не виконано умови: репутація.")).toBeTruthy();
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("marks a hidden file the viewer has opened", () => {
    render(
      <ForumPostFiles
        files={[file]}
        documentJson={documentOf({ gateId, mediaId: "m1", label: "README.md" })}
      />,
    );
    expect(screen.getByText("Прихований файл, вам відкритий")).toBeTruthy();
  });

  it("does not repeat an attached file inside the post text", () => {`,
  ],
]);

edit(web + "forum/forum-document.tsx", [
  [
    " * arrives as an empty `contentGate` node and is shown as a lock card.",
    " * arrives as an empty `contentGate` node and is shown as a lock card.\n * Attached files, locked or not, belong to the block under the post.",
  ],
]);
