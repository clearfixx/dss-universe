import "server-only";

import { cookies } from "next/headers";

import { adminGraphql } from "@/features/admin-elevation/admin-graphql";
import { ACCESS_COOKIE } from "@/features/auth/session-contract";

import {
  classifyFailure,
  type LocalizationOutcome,
} from "./localization-center-model";
import { CSRF_QUERY } from "./localization-center-operations";

const CSRF_HEADER = "x-dss-admin-csrf";

/**
 * The only path from the Localization Center to the API. Every administrative
 * read and write fetches a session-bound CSRF token first: the API applies the
 * CSRF guard to queries as well as mutations (LOC-04G G1). The token lives
 * only inside this call and is never returned to the browser.
 *
 * Fails closed: no main session means unauthenticated; any transport or
 * unknown error means unavailable, and no protected data is returned.
 */
export async function callLocalizationAdmin<T>(
  query: string,
  variables: Record<string, unknown> = {},
): Promise<LocalizationOutcome<T>> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return { ok: false, failure: { kind: "unauthenticated" } };

  const csrf = await adminGraphql<{ adminCsrfToken: { token: string } }>(
    token,
    CSRF_QUERY,
  );
  if (!csrf.ok) {
    return { ok: false, failure: classifyFailure(csrf.code, csrf.details) };
  }

  const result = await adminGraphql<T>(token, query, variables, {
    [CSRF_HEADER]: csrf.data.adminCsrfToken.token,
  });
  if (result.ok) return { ok: true, data: result.data };
  return { ok: false, failure: classifyFailure(result.code, result.details) };
}
