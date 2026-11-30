/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-upload-queue.tsx
 *
 * 🎯 Purpose:
 * Shows under the editor what is happening to each file being added, and the
 * metadata warning before images are attached as files (owner 2026-11-29).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
"use client";

import { CircleAlert, LoaderCircle, X } from "lucide-react";

import styles from "./editor-upload-queue.module.css";
import type { EditorUpload } from "./use-editor-uploads";

const PROGRESS: Partial<Record<EditorUpload["state"], string>> = {
  uploading: "Надсилається…",
  processing: "Перевіряється та обробляється…",
};

export function EditorUploadQueue({
  uploads,
  onConfirmImages,
  onCancelImages,
  onDismiss,
}: {
  uploads: readonly EditorUpload[];
  onConfirmImages: () => void;
  onCancelImages: () => void;
  onDismiss: (key: number) => void;
}) {
  const waiting = uploads.filter((upload) => upload.state === "confirm");
  const rest = uploads.filter((upload) => upload.state !== "confirm");
  if (!uploads.length) return null;
  return (
    <div className={styles.queue}>
      {waiting.length ? (
        <div role="alert" className={styles.warning}>
          <p>
            <strong>{waiting.map(({ file }) => file.name).join(", ")}</strong>:
            зображення буде збережено без змін. Разом із ним залишаться
            метадані: зокрема GPS-координати місця зйомки, дата та модель
            камери, якщо вони є у файлі.
          </p>
          <div>
            <button
              type="button"
              className={styles.accept}
              onClick={onConfirmImages}
            >
              Завантажити як є
            </button>
            <button type="button" onClick={onCancelImages}>
              Скасувати
            </button>
          </div>
        </div>
      ) : null}
      {rest.length ? (
        <ul aria-label="Завантаження файлів" aria-live="polite">
          {rest.map((upload) => (
            <li key={upload.key} data-state={upload.state}>
              {upload.state === "failed" ? (
                <CircleAlert size={16} aria-hidden="true" />
              ) : (
                <LoaderCircle
                  size={16}
                  aria-hidden="true"
                  className={styles.spin}
                />
              )}
              <span>
                <strong>{upload.file.name}</strong>
                <small>
                  {upload.state === "failed"
                    ? upload.error
                    : PROGRESS[upload.state]}
                </small>
              </span>
              {upload.state === "failed" ? (
                <button
                  type="button"
                  aria-label={`Прибрати ${upload.file.name} зі списку`}
                  onClick={() => onDismiss(upload.key)}
                >
                  <X size={15} aria-hidden="true" />
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
