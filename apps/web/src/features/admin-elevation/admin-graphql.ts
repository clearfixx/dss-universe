import "server-only";

import { siteConfig } from "@/config/site.config";

/**
 * Server-only GraphQL call with the main session bearer token. Transport
 * failures and malformed responses fail closed as SERVICE_UNAVAILABLE. Only
 * the error code is returned; messages, tokens and payloads are never logged.
 */
/** Conflict fields the API allowlists on CONFLICT errors (LOC-04F). Nothing else passes. */
export const SAFE_CONFLICT_DETAIL_KEYS = [
  "reason",
  "expectedVersion",
  "currentVersion",
  "currentGenerationId",
  "expectedSourceVersion",
  "currentSourceVersion",
] as const;

export type SafeConflictDetails = Partial<
  Record<(typeof SAFE_CONFLICT_DETAIL_KEYS)[number], unknown>
>;

export type AdminGraphqlOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; details?: SafeConflictDetails };

export async function adminGraphql<T>(
  token: string,
  query: string,
  variables?: Record<string, unknown>,
  extraHeaders?: Record<string, string>,
): Promise<AdminGraphqlOutcome<T>> {
  try {
    const response = await fetch(siteConfig.graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
        ...extraHeaders,
      },
      body: JSON.stringify({ query, variables }),
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    const payload = (await response.json()) as {
      data?: T | null;
      errors?: Array<{ extensions?: Record<string, unknown> }>;
    };
    if (payload.errors?.length) {
      const extensions = payload.errors[0]?.extensions ?? {};
      const code = extensions.code;
      return {
        ok: false,
        code: typeof code === "string" ? code : "SERVICE_UNAVAILABLE",
        details: pickConflictDetails(extensions),
      };
    }
    if (!response.ok || payload.data == null) {
      return { ok: false, code: "SERVICE_UNAVAILABLE" };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, code: "SERVICE_UNAVAILABLE" };
  }
}

function pickConflictDetails(extensions: Record<string, unknown>): SafeConflictDetails {
  const details: SafeConflictDetails = {};
  for (const key of SAFE_CONFLICT_DETAIL_KEYS) {
    if (extensions[key] !== undefined) details[key] = extensions[key];
  }
  return details;
}
