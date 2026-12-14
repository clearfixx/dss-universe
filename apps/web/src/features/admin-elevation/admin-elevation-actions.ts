"use server";

import { cookies } from "next/headers";

import { ACCESS_COOKIE } from "@/features/auth/session-contract";

import { adminGraphql, type AdminGraphqlOutcome } from "./admin-graphql";

export type ElevationActionState =
  | { status: "idle" }
  | { status: "done" }
  | { status: "error"; code: string };

const CSRF_HEADER = "x-dss-admin-csrf";

const CSRF_QUERY = `query AdminCsrfToken { adminCsrfToken { token } }`;

const ELEVATE = `mutation ElevateAdminSession($input: ElevateAdminSessionInput!) {
  elevateAdminSession(input: $input) { elevated }
}`;

const LOCK = `mutation LockAdminSession {
  lockAdminSession { elevated }
}`;

/**
 * Every administrative mutation fetches a session-bound CSRF token and sends it
 * in the header. The token is never returned to the browser as a value to
 * store: it lives only inside this server action call.
 */
async function mutateWithCsrf(
  query: string,
  variables: Record<string, unknown>,
): Promise<AdminGraphqlOutcome<unknown>> {
  const token = (await cookies()).get(ACCESS_COOKIE)?.value;
  if (!token) return { ok: false, code: "UNAUTHENTICATED" };

  const csrf = await adminGraphql<{ adminCsrfToken: { token: string } }>(
    token,
    CSRF_QUERY,
  );
  if (!csrf.ok) return csrf;

  return adminGraphql<unknown>(token, query, variables, {
    [CSRF_HEADER]: csrf.data.adminCsrfToken.token,
  });
}

/** Password confirmation. The password is never logged or echoed back. */
export async function elevateAdminSessionAction(
  _previous: ElevationActionState,
  formData: FormData,
): Promise<ElevationActionState> {
  const raw = formData.get("currentPassword");
  const password = typeof raw === "string" ? raw : "";
  if (password.length === 0 || password.length > 256) {
    return { status: "error", code: "EMPTY" };
  }
  const result = await mutateWithCsrf(ELEVATE, {
    input: { currentPassword: password },
  });
  return result.ok ? { status: "done" } : { status: "error", code: result.code };
}

/** Manual lock. Ends only the administrative elevation, never the main session. */
export async function lockAdminSessionAction(): Promise<ElevationActionState> {
  const result = await mutateWithCsrf(LOCK, {});
  return result.ok ? { status: "done" } : { status: "error", code: result.code };
}
