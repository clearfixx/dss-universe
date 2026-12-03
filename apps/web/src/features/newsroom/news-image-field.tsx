"use client";

import { LoaderCircle, Trash2, Upload } from "lucide-react";
import { useEffect, useId, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  editorMediaPreviewUrl,
  uploadEditorMedia,
} from "@/features/editor/editor-actions";
import {
  uploadAccept,
  uploadProblem,
} from "@/features/editor/editor-upload-model";

/**
 * One uploaded image for a News field (cover, preview, gallery item).
 * The parent owns the media ID; this field only uploads and clears it.
 */
export function NewsImageField({
  label,
  mediaId,
  onChange,
  disabled = false,
  hint,
  policy = "content-image",
}: {
  label: string;
  mediaId: string | null;
  onChange: (mediaId: string | null) => void;
  disabled?: boolean;
  hint?: string;
  /** The cover is public (news-cover); other images stay private. */
  policy?: "content-image" | "news-cover";
}) {
  const inputId = useId();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Preview of the file the author just picked; survives until it is removed.
  const [localPreview, setLocalPreview] = useState<string | null>(null);
  const [brokenPreview, setBrokenPreview] = useState(false);
  const [savedPreview, setSavedPreview] = useState<string | null>(null);

  // Saved files are private until published: ask for access when shown.
  useEffect(() => {
    if (!mediaId || localPreview) return;
    let cancelled = false;
    void editorMediaPreviewUrl(mediaId).then((url) => {
      if (cancelled) return;
      setSavedPreview(url);
      setBrokenPreview(!url);
    });
    return () => {
      cancelled = true;
    };
  }, [mediaId, localPreview]);

  const upload = async (file: File | undefined) => {
    if (!file) return;
    const problem = uploadProblem(file, "image");
    if (problem) {
      setError(problem);
      return;
    }
    setUploading(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("file", file);
      const sent = await uploadEditorMedia("image", body, policy);
      if (!sent.ok) throw new Error(sent.error);
      setLocalPreview(URL.createObjectURL(file));
      setBrokenPreview(false);
      onChange(sent.mediaId);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Не вдалося завантажити зображення.",
      );
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="min-w-0 space-y-2 text-sm font-medium">
      <span>{label}</span>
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
          {mediaId ? "Замінити" : "Завантажити"}
          <input
            id={inputId}
            type="file"
            accept={uploadAccept("image")}
            className="sr-only"
            disabled={disabled || uploading}
            onChange={(event) => {
              void upload(event.target.files?.[0]);
              event.target.value = "";
            }}
          />
        </label>
        {mediaId ? (
          <>
            {localPreview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={localPreview}
                alt="Прев'ю обкладинки"
                className="size-20 rounded-md border border-border object-cover"
              />
            ) : !brokenPreview ? (
              // Saved media: a short-lived signed URL the author or an editor may read.
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={savedPreview ?? undefined}
                alt="Прев'ю обкладинки"
                className="size-20 rounded-md border border-border object-cover"
                onError={() => setBrokenPreview(true)}
              />
            ) : (
              <span className="flex size-20 items-center justify-center rounded-md border border-dashed border-border text-center text-xs text-muted-foreground">
                {"Прев’ю недоступне"}
              </span>
            )}
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={disabled || uploading}
              onClick={() => {
                setLocalPreview(null);
                setBrokenPreview(false);
                onChange(null);
              }}
            >
              <Trash2 className="size-4" /> Прибрати
            </Button>
          </>
        ) : null}
      </div>
      {hint ? (
        <p className="text-xs font-normal text-muted-foreground">{hint}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs font-normal text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
