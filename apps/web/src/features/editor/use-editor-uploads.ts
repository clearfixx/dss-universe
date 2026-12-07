/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/use-editor-uploads.ts
 *
 * 🎯 Purpose:
 * The editor's upload queue: confirmation for images, sending, waiting for
 * Media processing and handing each READY file back for insertion.
 *
 * 🧠 Responsibilities:
 * • holds attached images until the author accepts that metadata stays;
 * • reports the queue as busy so a post is not published without its files;
 * • stops polling when the editor goes away.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { editorMediaStatus, uploadEditorMedia } from "./editor-actions";
import {
  isImageFile,
  uploadProblem,
  type EditorUploadMode,
} from "./editor-upload-model";

export const UPLOAD_POLL_MS = 1500;
/** About three minutes; a slower file stays available in "Мої файли". */
const POLL_LIMIT = 120;

export type EditorUpload = Readonly<{
  key: number;
  mode: EditorUploadMode;
  file: File;
  state: "confirm" | "uploading" | "processing" | "failed";
  error?: string;
}>;

export type EditorUploaded = Readonly<{
  mode: EditorUploadMode;
  mediaId: string;
  label: string;
}>;

const pause = () =>
  new Promise((resolve) => window.setTimeout(resolve, UPLOAD_POLL_MS));

export function useEditorUploads(
  onReady: (uploaded: EditorUploaded) => void,
  onBusyChange?: (busy: boolean) => void,
  attachmentPolicy:
    | "attachment"
    | "news-attachment"
    | "content-image" = "attachment",
) {
  const [uploads, setUploads] = useState<EditorUpload[]>([]);
  const nextKey = useRef(0);
  const alive = useRef(true);
  const callbacks = useRef({ onReady, onBusyChange });
  useEffect(() => {
    callbacks.current = { onReady, onBusyChange };
  });
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      callbacks.current.onBusyChange?.(false);
    };
  }, []);

  const busy = uploads.some((upload) => upload.state !== "failed");
  useEffect(() => {
    callbacks.current.onBusyChange?.(busy);
  }, [busy]);

  const patch = useCallback(
    (key: number, change: Partial<EditorUpload>): void =>
      setUploads((current) =>
        current.map((upload) =>
          upload.key === key ? { ...upload, ...change } : upload,
        ),
      ),
    [],
  );
  const remove = useCallback(
    (key: number): void =>
      setUploads((current) => current.filter((upload) => upload.key !== key)),
    [],
  );

  const send = useCallback(
    async ({ key, mode, file }: EditorUpload): Promise<void> => {
      patch(key, { state: "uploading" });
      const fail = (error: string) => patch(key, { state: "failed", error });
      const body = new FormData();
      body.set("file", file);
      const sent = await uploadEditorMedia(mode, body, attachmentPolicy).catch(
        () => ({
          ok: false as const,
          error: "Не вдалося надіслати файл. Перевірте з'єднання.",
        }),
      );
      if (!sent.ok) return fail(sent.error);
      patch(key, { state: "processing" });
      let unavailableChecks = 0;
      for (let attempt = 0; attempt < POLL_LIMIT; attempt += 1) {
        await pause();
        if (!alive.current) return;
        const status = await editorMediaStatus(sent.mediaId).catch(() => null);
        if (!alive.current) return;
        unavailableChecks = status === null ? unavailableChecks + 1 : 0;
        if (unavailableChecks >= 3) {
          return fail(
            "Не вдалося перевірити стан файлу. Перевірте з'єднання та відкрийте «Мої файли».",
          );
        }
        if (status === "READY") {
          callbacks.current.onReady({
            mode,
            mediaId: sent.mediaId,
            label: file.name,
          });
          return remove(key);
        }
        if (status === "QUARANTINED" || status === "REJECTED") {
          return fail("Файл не пройшов перевірку безпеки.");
        }
        if (status === "FAILED") return fail("Не вдалося обробити файл.");
      }
      fail(
        "Файл залишився в черзі обробки. Перевірте «Мої файли» пізніше або повідомте підтримку.",
      );
    },
    [attachmentPolicy, patch, remove],
  );

  const add = useCallback(
    (files: readonly File[], mode: EditorUploadMode): void => {
      const added = files.map((file): EditorUpload => {
        const key = ++nextKey.current;
        const problem = uploadProblem(file, mode);
        if (problem) {
          return { key, mode, file, state: "failed", error: problem };
        }
        // An inline picture is re-encoded; an attached one keeps its metadata.
        const confirm = mode === "attachment" && isImageFile(file);
        return { key, mode, file, state: confirm ? "confirm" : "uploading" };
      });
      setUploads((current) => [...current, ...added]);
      for (const upload of added) {
        if (upload.state === "uploading") void send(upload);
      }
    },
    [send],
  );

  const confirmImages = useCallback((): void => {
    for (const upload of uploads) {
      if (upload.state === "confirm") void send(upload);
    }
  }, [send, uploads]);

  const cancelImages = useCallback(
    (): void =>
      setUploads((current) =>
        current.filter((upload) => upload.state !== "confirm"),
      ),
    [],
  );

  return { uploads, busy, add, confirmImages, cancelImages, remove };
}
