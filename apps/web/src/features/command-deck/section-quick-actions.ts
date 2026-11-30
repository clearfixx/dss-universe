"use server";

/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Command Deck
 * 📄 File: apps/web/src/features/command-deck/section-quick-actions.ts
 *
 * 🎯 Purpose:
 * Server actions of the lock and key buttons on a forum row.
 *
 * ⚠️ Important:
 * Both save through the audited Command Deck batch over freshly read
 * settings; the API checks the right to manage the forum structure.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { saveForumSettings } from "./command-deck-actions";
import { loadCommunityHubAdmin, loadSectionAccess } from "./command-deck-data";
import { findForumDraft, toForumInput } from "./community-hub-admin-model";
import {
  audienceLevel,
  withAudience,
  type AudienceLevel,
} from "./section-access-model";

type Outcome = { ok: true } | { ok: false; error: string };

const UNREADABLE = "Не вдалося прочитати налаштування форуму.";

async function freshDraft(forumId: string) {
  const source = await loadCommunityHubAdmin().catch(() => null);
  return source ? findForumDraft(source.forumCategories, forumId) : null;
}

export async function setSectionReadOnly(
  forumId: string,
  readOnly: boolean,
): Promise<Outcome> {
  const draft = await freshDraft(forumId);
  if (!draft) return { ok: false, error: UNREADABLE };
  const result = await saveForumSettings({
    categories: [],
    forums: [
      {
        id: forumId,
        resetAccess: false,
        input: {
          ...toForumInput(draft),
          allowTopics: !readOnly,
          allowReplies: !readOnly,
        },
      },
    ],
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error.message };
}

export async function loadSectionAudience(
  forumId: string,
): Promise<AudienceLevel | null> {
  const access = await loadSectionAccess({ forumId }).catch(() => null);
  return access ? audienceLevel(access.effective) : null;
}

export async function setSectionAudience(
  forumId: string,
  level: AudienceLevel,
): Promise<Outcome> {
  const [draft, access] = await Promise.all([
    freshDraft(forumId),
    loadSectionAccess({ forumId }).catch(() => null),
  ]);
  if (!draft || !access) return { ok: false, error: UNREADABLE };
  // Choosing the current level must not freeze an inherited matrix.
  if (audienceLevel(access.effective) === level) return { ok: true };
  const result = await saveForumSettings({
    categories: [],
    forums: [
      {
        id: forumId,
        resetAccess: false,
        input: toForumInput(draft),
        access: withAudience(access.effective, level),
      },
    ],
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error.message };
}
