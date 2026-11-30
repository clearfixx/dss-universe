/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-report-model.ts
 *
 * 🎯 Purpose:
 * Report reasons (owner mockup) and their wording.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { ForumReportCategory } from "@/gql/graphql";

export const REPORT_REASONS: ReadonlyArray<{
  id: ForumReportCategory;
  label: string;
}> = [
  { id: "SPAM", label: "спам" },
  { id: "ABUSE", label: "образа" },
  { id: "OFFTOPIC", label: "офтоп" },
  { id: "ILLEGAL", label: "незаконний вміст" },
  { id: "OTHER", label: "інше" },
];

export const reportReason = (category: ForumReportCategory): string =>
  REPORT_REASONS.find(({ id }) => id === category)?.label ?? "інше";

const SCARGES = ["скарга", "скарги", "скарг"] as const;

export function reportCount(count: number): string {
  const last = count % 10;
  const teen = count % 100;
  const form =
    last === 1 && teen !== 11
      ? SCARGES[0]
      : last >= 2 && last <= 4 && (teen < 12 || teen > 14)
        ? SCARGES[1]
        : SCARGES[2];
  return `${count} ${form}`;
}
