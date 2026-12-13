import "server-only";

import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/features/auth/session-contract";

import { adminGraphql } from "./admin-graphql";

/**
 * Headers for an administrative mutation: the main session bearer plus a
 * session-bound CSRF token fetched from the API just before the call. Fails
 * closed; the error carries only a code, never a token.
 */
export const ADMIN_CSRF_HEADER = "x-dss-admin-csrf";

const CSRF_QUERY = `query AdminCsrfToken { adminCsrfToken { token } }`;

export class AdminElevationContextError extends Error {
  constructor(readonly code: string) {
    super(code);
    this.name = "AdminElevationContextError";
  }
}

export async function adminMutationHeaders(): Promise<Record<string, string>> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) throw new AdminElevationContextError("UNAUTHENTICATED");
  const csrf = await adminGraphql<{ adminCsrfToken: { token: string } }>(
    token,
    CSRF_QUERY,
  );
  if (!csrf.ok) throw new AdminElevationContextError(csrf.code);
  return {
    authorization: `Bearer ${token}`,
    [ADMIN_CSRF_HEADER]: csrf.data.adminCsrfToken.token,
  };
}

/** Apollo request context for an administrative mutation. */
export async function adminApolloContext(): Promise<{
  headers: Record<string, string>;
}> {
  return { headers: await adminMutationHeaders() };
}
