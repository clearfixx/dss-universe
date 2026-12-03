/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: DSS Editor Frontend
 * 📄 File: apps/web/src/features/editor/editor-upload-model.ts
 *
 * 🎯 Purpose:
 * File kinds the editor can upload and the checks made before sending one.
 *
 * ⚠️ Important:
 * These mirror the Media upload policies for early feedback only; the API
 * enforces the policy and inspects the real content.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export type EditorUploadMode = "image" | "attachment" | "video";

const IMAGE_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

const FILE_TYPES: Record<string, string> = {
  ...IMAGE_TYPES,
  pdf: "application/pdf",
  zip: "application/zip",
  txt: "text/plain",
  md: "text/markdown",
};

const VIDEO_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
};

const LIMITS: Record<EditorUploadMode, number> = {
  image: 5 * 1024 * 1024,
  attachment: 25 * 1024 * 1024,
  video: 200 * 1024 * 1024,
};

const typesFor = (mode: EditorUploadMode) =>
  mode === "image" ? IMAGE_TYPES : mode === "video" ? VIDEO_TYPES : FILE_TYPES;

const extensionOf = (name: string) =>
  name.includes(".") ? name.split(".").pop()!.toLowerCase() : "";

export function uploadAccept(mode: EditorUploadMode): string {
  return Object.keys(typesFor(mode))
    .map((extension) => `.${extension}`)
    .join(",");
}

/**
 * The declared type comes from the extension: browsers report none for
 * Markdown, and Windows names ZIP differently from the policy.
 */
export function uploadMimeType(name: string, mode: EditorUploadMode = "attachment"): string | null {
  return typesFor(mode)[extensionOf(name)] ?? null;
}

export function isImageFile(file: File): boolean {
  return extensionOf(file.name) in IMAGE_TYPES;
}

/** Why this file cannot be sent, or null. */
export function uploadProblem(
  file: File,
  mode: EditorUploadMode,
): string | null {
  if (!(extensionOf(file.name) in typesFor(mode))) {
    if (mode === "video") return "Такий тип не підтримується. Можна MP4 або WebM.";
    return mode === "image"
      ? "Такий тип не підтримується. Можна JPG, PNG або WebP."
      : "Такий тип не підтримується. Можна JPG, PNG, WebP, PDF, ZIP, TXT або MD.";
  }
  if (file.size === 0) return "Файл порожній.";
  if (file.size > LIMITS[mode]) {
    return `Файл завеликий: ліміт ${LIMITS[mode] / 1024 / 1024} МБ.`;
  }
  return null;
}
