"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { EditorUploadQueue } from "@/features/editor/editor-upload-queue";
import { useEditorUploads } from "@/features/editor/use-editor-uploads";
import { sendMessage } from "./message-actions";

export function MessageComposer({ recipientId }: { recipientId: string }) {
  const router = useRouter();
  const [body, setBody] = useState("");
  const [files, setFiles] = useState<{ id: string; name: string }[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const uploads = useEditorUploads(({ mediaId, label }) => {
    setFiles((current) => [...current, { id: mediaId, name: label }]);
  });
  const submit = () =>
    startTransition(async () => {
      try {
        const conversationId = await sendMessage(
          recipientId,
          body,
          files.map(({ id }) => id),
        );
        setBody("");
        setFiles([]);
        setMessage(null);
        router.replace(`/messages/${encodeURIComponent(conversationId)}`);
        router.refresh();
      } catch (error) {
        setMessage(
          error instanceof Error
            ? error.message
            : "Не вдалося надіслати повідомлення.",
        );
      }
    });
  return (
    <section
      aria-label="Нове повідомлення"
      className="space-y-3 rounded-card border border-border bg-card p-4"
    >
      <label
        htmlFor="private-message-body"
        className="block text-sm font-medium"
      >
        Повідомлення
      </label>
      <Textarea
        id="private-message-body"
        value={body}
        onChange={(event) => setBody(event.target.value)}
        rows={5}
        maxLength={10000}
        placeholder="Напишіть повідомлення…"
      />
      <label className="inline-block cursor-pointer rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary">
        Додати файли
        <input
          className="sr-only"
          type="file"
          multiple
          accept=".jpg,.jpeg,.png,.webp,.pdf,.zip,.txt,.md"
          onChange={(event) => {
            if (event.target.files)
              uploads.add(Array.from(event.target.files), "attachment");
            event.target.value = "";
          }}
        />
      </label>
      <EditorUploadQueue
        uploads={uploads.uploads}
        onConfirmImages={uploads.confirmImages}
        onCancelImages={uploads.cancelImages}
        onDismiss={uploads.remove}
      />
      {files.length ? (
        <ul aria-label="Прикріплені файли" className="space-y-1 text-sm">
          {files.map((file) => (
            <li key={file.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate">{file.name}</span>
              <button
                type="button"
                className="text-link hover:underline"
                onClick={() =>
                  setFiles((current) =>
                    current.filter((item) => item.id !== file.id),
                  )
                }
                aria-label={`Прибрати ${file.name}`}
              >
                Прибрати
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div>
        <Button
          type="button"
          onClick={submit}
          disabled={pending || uploads.busy || (!body.trim() && !files.length)}
        >
          {pending ? "Надсилається…" : "Надіслати"}
        </Button>
      </div>
      {message ? (
        <p role="alert" className="text-sm text-destructive">
          {message}
        </p>
      ) : null}
    </section>
  );
}
