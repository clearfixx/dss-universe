// One-off edit: tests for the reworked dialog. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/web/src/features/editor/editor-resource-dialog.spec.tsx";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");

const from = text.indexOf('  it("sends a new image through');
const to = text.indexOf('  it("debounces member search');
if (from < 0 || to < 0) throw new Error("bounds");
text =
  text.slice(0, from) +
  `  it("starts on the upload tab and hands every chosen file to the editor", () => {
    const files = vi.fn();
    const { container } = render(
      <EditorMediaDialog
        mode="attachment"
        onClose={vi.fn()}
        onSelect={vi.fn()}
        onFiles={files}
      />,
    );
    expect(
      screen.getByRole("tab", { name: "Завантажити" }),
    ).toHaveAttribute("aria-selected", "true");
    const chosen = [new File(["a"], "a.zip"), new File(["b"], "b.md")];
    fireEvent.change(
      container.querySelector<HTMLInputElement>('input[type="file"]')!,
      { target: { files: chosen } },
    );
    expect(files).toHaveBeenCalledWith(chosen);
    // Earlier files are looked up only when their tab is opened.
    expect(searchEditorMedia).not.toHaveBeenCalled();
  });

` +
  text.slice(to);

text = text.replace(
  /<EditorMediaDialog mode="image" onClose=\{vi\.fn\(\)\} onSelect=\{(select|vi\.fn\(\))\} \/>,\n    \);\n/g,
  (_, onSelect) => `<EditorMediaDialog
        mode="image"
        onClose={vi.fn()}
        onSelect={${onSelect}}
        onFiles={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Мої файли" }));
`,
);
text = text
  .replace("  uploadEditorMedia,\n} from", "} from")
  .replace("  uploadEditorMedia: vi.fn(),\n", "");
writeFileSync(path, text);

const composer = "apps/web/src/features/forum/forum-topic-composer.spec.tsx";
let spec = readFileSync(composer, "utf8").replace(/\r\n/g, "\n");
spec = spec.replace(
  /^(\s*)allowsGatedContent: (true|false),$/gm,
  "$1allowsGatedContent: $2,\n$1allowAttachments: true,",
);
writeFileSync(composer, spec);
