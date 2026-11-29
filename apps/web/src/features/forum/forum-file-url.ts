/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-file-url.ts
 *
 * 🎯 Purpose:
 * Turns the API's file paths into links that work from the web origin.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { siteConfig } from "@/config/site.config";

export function forumFileUrl(path: string): string {
  if (/^https?:\/\//.test(path)) return path;
  return `${new URL(siteConfig.apiUrl).origin}${path}`;
}
