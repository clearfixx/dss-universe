// One-off edit: finished uploads must not pile up blank lines.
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
const editor = "apps/web/src/features/editor/";

edit(editor + "dss-editor.tsx", [
  [
    `    editor.commands.insertContentAt(
      editor.state.doc.content.size,
      mediaNode(uploaded.mode, uploaded.mediaId, uploaded.label),`,
    `    // Before a trailing empty line, so several files leave no gaps between them.
    const { doc } = editor.state;
    const last = doc.lastChild;
    const trailing =
      last?.type.name === "paragraph" && last.content.size === 0
        ? last.nodeSize
        : 0;
    editor.commands.insertContentAt(
      doc.content.size - trailing,
      mediaNode(uploaded.mode, uploaded.mediaId, uploaded.label),`,
  ],
]);

edit(editor + "dss-editor-uploads.spec.tsx", [
  [
    `  it("asks before attaching a pasted image`,
    `  it("leaves no blank lines between several files", async () => {
    vi.mocked(uploadEditorMedia)
      .mockResolvedValueOnce({ ok: true, mediaId: "media-1" })
      .mockResolvedValueOnce({ ok: true, mediaId: "media-2" });
    vi.mocked(editorMediaStatus).mockResolvedValue("READY");
    const { surface, value } = await editor(["MEDIA_UPLOAD"]);

    drop(surface, [new File(["a"], "a.zip"), new File(["b"], "b.zip")]);
    await tick(UPLOAD_POLL_MS * 2);

    const blocks = (
      JSON.parse(value()) as { content: { content: { type: string }[] } }
    ).content.content.map(({ type }) => type);
    expect(blocks).toEqual(["attachment", "attachment", "paragraph"]);
  });

  it("asks before attaching a pasted image`,
  ],
]);
