/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Forum (Community Hub)
 * 📄 File: apps/api/src/modules/forum/domain/types/forum-report.type.ts
 *
 * 🎯 Purpose:
 * Why a member may report a post (owner mockup 2026-11-30).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export const ForumReportCategory = {
  SPAM: 'SPAM',
  ABUSE: 'ABUSE',
  OFFTOPIC: 'OFFTOPIC',
  ILLEGAL: 'ILLEGAL',
  OTHER: 'OTHER',
} as const;
export type ForumReportCategory =
  (typeof ForumReportCategory)[keyof typeof ForumReportCategory];
