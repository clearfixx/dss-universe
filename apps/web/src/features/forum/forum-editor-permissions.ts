/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-editor-permissions.ts
 *
 * 🎯 Purpose:
 * Editor tools a forum section offers: files and hidden content.
 *
 * ⚠️ Important:
 * This only decides which controls show; the API enforces section rules.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { EditorPermission } from "@dss/editor";

export function forumEditorPermissions(
  allowsAttachments: boolean,
  allowsGatedContent: boolean,
): EditorPermission[] {
  return [
    ...(allowsAttachments ? (["MEDIA_UPLOAD"] as const) : []),
    ...(allowsGatedContent ? (["CONTENT_GATE_CONFIGURE"] as const) : []),
  ];
}
