import "server-only";

import { siteConfig } from "@/config/site.config";

/**
 * Server-only GraphQL call with the main session bearer token. Transport
 * failures and malformed responses fail closed as SERVICE_UNAVAILABLE. Only
 * the error code is returned; messages, tokens and payloads are never logged.
 */
export type AdminGraphqlOutcome<T> =
  | { ok: true; data: T }
  | { ok: false; code: string };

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
      errors?: Array<{ extensions?: { code?: unknown } }>;
    };
    if (payload.errors?.length) {
      const code = payload.errors[0]?.extensions?.code;
      return { ok: false, code: typeof code === "string" ? code : "SERVICE_UNAVAILABLE" };
    }
    if (!response.ok || payload.data == null) {
      return { ok: false, code: "SERVICE_UNAVAILABLE" };
    }
    return { ok: true, data: payload.data };
  } catch {
    return { ok: false, code: "SERVICE_UNAVAILABLE" };
  }
}
