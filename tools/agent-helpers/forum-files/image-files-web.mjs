// One-off edit: warn about metadata before an image is attached as a file.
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

edit(editor + "editor-resource-dialog.tsx", [
  [
    `  const { items, loading, error, run } = useServerSearch<MediaItem>(`,
    `  // An image attached as a file waits here until the author accepts that its
  // metadata stays inside.
  const [pendingImage, setPendingImage] = useState<File | null>(null);
  const { items, loading, error, run } = useServerSearch<MediaItem>(`,
  ],
  [
    `                  : ".pdf,.zip,.txt,.md"`,
    `                  : ".jpg,.jpeg,.png,.webp,.pdf,.zip,.txt,.md"`,
  ],
  [
    `                if (file) void upload(file);`,
    `                if (file && mode === "attachment" && isImageFile(file)) {
                  setPendingImage(file);
                } else if (file) {
                  setPendingImage(null);
                  void upload(file);
                }`,
  ],
  [
    `      {uploadNotice ? <p className={styles.notice}>{uploadNotice}</p> : null}`,
    `      {pendingImage ? (
        <div role="alert" className={styles.warning}>
          <p>
            <strong>{pendingImage.name}</strong> буде збережено без змін. Разом
            із зображенням залишаться його метадані: зокрема GPS-координати
            місця зйомки, дата та модель камери, якщо вони є у файлі.
          </p>
          <div>
            <button
              type="button"
              className={styles.upload}
              disabled={uploading}
              onClick={() => {
                setPendingImage(null);
                void upload(pendingImage);
              }}
            >
              Завантажити як є
            </button>
            <button
              type="button"
              className={styles.refresh}
              onClick={() => setPendingImage(null)}
            >
              Скасувати
            </button>
          </div>
        </div>
      ) : null}
      {uploadNotice ? <p className={styles.notice}>{uploadNotice}</p> : null}`,
  ],
  [
    `export function EditorMediaDialog({`,
    `function isImageFile(file: File): boolean {
  return (
    file.type.startsWith("image/") || /\.(jpe?g|png|webp)$/i.test(file.name)
  );
}

export function EditorMediaDialog({`,
  ],
]);

edit(editor + "editor-resource-dialog.module.css", [
  [
    `.grid {`,
    `.warning {
  margin-top: 10px;
  border: 1px solid rgba(251, 191, 36, 0.45);
  border-radius: 11px;
  padding: 11px 13px;
  background: rgba(251, 191, 36, 0.08);
  color: #fde68a;
  font-size: 13px;
}

.warning p {
  margin: 0 0 10px;
  overflow-wrap: anywhere;
}

.warning div {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.grid {`,
  ],
]);

edit(editor + "editor-resource-dialog.spec.tsx", [
  [
    `  it("debounces member search`,
    `  it("warns about metadata before attaching an image as a file", async () => {
    vi.mocked(searchEditorMedia).mockResolvedValue({ ok: true, items: [] });
    vi.mocked(uploadEditorMedia).mockResolvedValue({
      sessionId: "session-2",
      filename: "photo.jpg",
      status: "COMPLETED",
    });
    const { container } = render(
      <EditorMediaDialog
        mode="attachment"
        onClose={vi.fn()}
        onSelect={vi.fn()}
      />,
    );
    const input =
      container.querySelector<HTMLInputElement>('input[type="file"]')!;
    const pick = () =>
      fireEvent.change(input, {
        target: {
          files: [new File(["jpg"], "photo.jpg", { type: "image/jpeg" })],
        },
      });

    pick();
    expect(screen.getByRole("alert")).toHaveTextContent("GPS-координати");
    fireEvent.click(screen.getByRole("button", { name: "Скасувати" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(uploadEditorMedia).not.toHaveBeenCalled();

    pick();
    fireEvent.click(screen.getByRole("button", { name: "Завантажити як є" }));
    await waitFor(() => expect(uploadEditorMedia).toHaveBeenCalledTimes(1));
    expect(vi.mocked(uploadEditorMedia).mock.calls[0]![0]).toBe("attachment");
  });

  it("debounces member search`,
  ],
]);
