"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/quick-settings-actions.ts
 *
 * 🎯 Purpose:
 * Server actions of the quick settings dialog on the forum pages.
 *
 * ⚠️ Important:
 * Saving goes through the same audited batch as Command Deck; the API checks
 * the right to manage the forum structure.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { saveForumSettings } from "./command-deck-actions";
import { loadCommunityHubAdmin } from "./command-deck-data";
import {
  planQuickSave,
  readQuickSettings,
  type QuickChange,
  type QuickTarget,
} from "./quick-settings-model";

export async function loadQuickSettings(target: QuickTarget) {
  const source = await loadCommunityHubAdmin().catch(() => null);
  return source ? readQuickSettings(source, target) : null;
}

export async function saveQuickSettings(
  target: QuickTarget,
  change: QuickChange,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const source = await loadCommunityHubAdmin().catch(() => null);
  if (!source)
    return { ok: false, error: "Не вдалося прочитати налаштування." };
  const plan = planQuickSave(source, target, change);
  if (!plan) {
    return {
      ok: false,
      error: "Список розділів щойно змінився. Відкрийте вікно ще раз.",
    };
  }
  if (!plan.categories.length && !plan.forums.length) return { ok: true };
  const result = await saveForumSettings(plan);
  return result.ok ? { ok: true } : { ok: false, error: result.error.message };
}
