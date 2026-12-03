"use client";

import { LoaderCircle, Trash2, Upload } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { uploadEditorMedia } from "@/features/editor/editor-actions";
import {
  uploadAccept,
  uploadProblem,
} from "@/features/editor/editor-upload-model";

/** One video file for a Video News item (MP4 or WebM, up to 200 MB). */
export function NewsVideoField({
  mediaId,
  onChange,
  disabled = false,
}: {
  mediaId: string | null;
  onChange: (mediaId: string | null) => void;
  disabled?: boolean;
}) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localPreview, setLocalPreview] = useState<string | null>(null);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const problem = uploadProblem(file, "video");
    if (problem) {
      setError(problem);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const sent = await uploadEditorMedia("video", body);
      if (!sent.ok) throw new Error(sent.error);
      setLocalPreview(URL.createObjectURL(file));
      onChange(sent.mediaId);
    } catch (reason) {
      setError(
        reason instanceof Error ? reason.message : "Не вдалося завантажити відео.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2 text-sm font-medium">
      <span>Відеофайл</span>
      <div className="flex flex-wrap items-center gap-2">
        <label
          htmlFor={inputId}
          className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border px-3 py-2 text-sm"
          aria-disabled={disabled || uploading}
        >
          {uploading ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Upload className="size-4" />
          )}
          {mediaId ? "Замінити" : "Завантажити відео"}
          <input
            id={inputId}
            type="file"
            accept={uploadAccept("video")}
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {mediaId ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={disabled || uploading}
            onClick={() => {
              setLocalPreview(null);
              onChange(null);
            }}
          >
            <Trash2 className="size-4" /> Прибрати
          </Button>
        ) : null}
      </div>
      {mediaId && localPreview ? (
        // The file just picked plays from memory; saved files keep the same ID.
        <video
          src={localPreview}
          controls
          muted
          className="max-h-56 rounded-md border border-border"
        />
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-normal text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
