/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Forum
 * 📄 File: apps/web/src/features/forum/forum-client-headers.ts
 *
 * 🎯 Purpose:
 * New posts reach the API from this server, so the author's own User-Agent
 * and address chain are passed on for the staff IP+UA record.
 *
 * ⚠️ Important:
 * The API believes X-Forwarded-For only for the hops named in TRUST_PROXY,
 * and the first entry is only as honest as the proxy in front of this
 * server. Send these headers with post creation only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
const FORWARDED = ["user-agent", "x-forwarded-for"] as const;

export function forumClientHeaders(incoming: {
  get(name: string): string | null;
}): Record<string, string> {
  const result: Record<string, string> = {};
  for (const name of FORWARDED) {
    const value = incoming.get(name)?.trim();
    if (value) result[name] = value;
  }
  return result;
}
