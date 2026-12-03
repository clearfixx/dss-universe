/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Session Routing
 * 📄 File: apps/web/src/proxy.ts
 *
 * 🎯 Purpose:
 * Routes guest and protected page requests using existing session contracts.
 *
 * 🧠 Responsibilities:
 * • redirects requests according to session freshness;
 * • delegates token renewal to the authentication API;
 * • propagates or clears session cookies without exposing token contents.
 *
 * 🏗️ Architecture:
 * Request adapter; backend remains the authority for authentication.
 *
 * ⚠️ Important:
 * Preserve safe return paths and distinguish API unavailability from rejection.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import {
  BAN_COOKIE,
  BAN_PATH,
  isOpenDuringBan,
} from "@/features/ban/ban-contract";
import {
  ACCESS_COOKIE,
  ACCESS_TOKEN_MAX_AGE,
  isAccessTokenFresh,
  isProtectedPath,
  PERSISTENT_SESSION_COOKIE,
  REFRESH_COOKIE,
  REFRESH_TOKEN_MAX_AGE,
  safeReturnTo,
  sessionCookieOptions,
} from "@/features/auth/session-contract";

type RefreshedSession = {
  accessToken: string;
  refreshToken: string;
};

type RefreshResult =
  | { status: "refreshed"; session: RefreshedSession }
  | { status: "rejected" | "unavailable" };

const REFRESH_MUTATION = `
  mutation RefreshSession($input: RefreshTokenInput!) {
    refreshTokens(input: $input) {
      tokens { accessToken refreshToken }
    }
  }
`;

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // A banned account has no session: while its ticket is held, every page
  // leads to the ban screen.
  if (request.cookies.has(BAN_COOKIE)) {
    if (!isOpenDuringBan(pathname))
      return NextResponse.redirect(new URL(BAN_PATH, request.url));
    if (pathname !== "/login") return NextResponse.next();
  }
  const protectedRoute = isProtectedPath(pathname);
  const accessToken = request.cookies.get(ACCESS_COOKIE)?.value;
  const hasSessionCookie = Boolean(
    accessToken ||
    request.cookies.has(REFRESH_COOKIE) ||
    request.cookies.has(PERSISTENT_SESSION_COOKIE),
  );

  if (isAccessTokenFresh(accessToken)) {
    // A JWT exp claim is only a routing hint, never proof of identity.
    // Guest-only pages validate the viewer server-side before redirecting.
    return NextResponse.next();
  }

  const refreshToken = request.cookies.get(REFRESH_COOKIE)?.value;
  if (refreshToken) {
    const refresh = await refreshSession(refreshToken);
    if (refresh.status === "refreshed") {
      // Even a successful token refresh is not an instruction to redirect
      // before the login/register route validates the current viewer.
      const response = nextWithSession(request, refresh.session);
      writeSessionCookies(
        response,
        refresh.session,
        request.cookies.has(PERSISTENT_SESSION_COOKIE),
      );
      return response;
    }

    if (refresh.status === "unavailable") {
      return protectedRoute
        ? redirectToLogin(request, `${pathname}${search}`, "unavailable")
        : nextWithoutAccess(request);
    }
  }

  if (protectedRoute) {
    const response = redirectToLogin(request, `${pathname}${search}`);
    if (hasSessionCookie) clearSessionCookies(response);
    return response;
  }

  const response = NextResponse.next();
  if (accessToken || refreshToken) clearSessionCookies(response);
  return response;
}

export const config = {
  matcher: ["/((?!api|banned/files|_next/static|_next/image|favicon.ico|.*\\..*).*)"],
};

const INVALID_CREDENTIALS_MESSAGE = "Invalid email or password";

async function refreshSession(refreshToken: string): Promise<RefreshResult> {
  try {
    const response = await fetch(
      process.env.NEXT_PUBLIC_GRAPHQL_URL ??
        "http://localhost:3001/api/graphql",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        cache: "no-store",
        signal: AbortSignal.timeout(8_000),
        body: JSON.stringify({
          query: REFRESH_MUTATION,
          variables: { input: { refreshToken } },
        }),
      },
    );

    // A rate limit, timeout, or upstream failure is not a rejected session.
    // Preserve the refresh credential so a later request can retry.
    if (response.status === 408 || response.status === 429 || response.status >= 500) {
      return { status: "unavailable" };
    }
    // Invalid/expired refresh credentials are generally 4xx. Do not attempt
    // to parse their body: the API may legitimately respond with plain text.
    if (!response.ok) return { status: "rejected" };

    const body = (await response.json()) as {
      data?: { refreshTokens?: { tokens?: RefreshedSession } };
      errors?: unknown[];
    };
    // Only the API's credential denial rejects the session. Any other GraphQL
    // error (for example a database failure) keeps the cookies for a retry.
    if (body.errors?.length) {
      const denied = body.errors.some(
        (error) =>
          typeof error === "object" &&
          error !== null &&
          (error as { message?: unknown }).message === INVALID_CREDENTIALS_MESSAGE,
      );
      return { status: denied ? "rejected" : "unavailable" };
    }

    const session = body.data?.refreshTokens?.tokens;
    if (
      typeof session?.accessToken !== "string" ||
      !session.accessToken.trim() ||
      typeof session.refreshToken !== "string" ||
      !session.refreshToken.trim()
    ) {
      // Unexpected successful API response: don't replace valid credentials
      // with undefined or empty tokens, and don't destroy a recoverable session.
      return { status: "unavailable" };
    }
    return { status: "refreshed", session };
  } catch {
    return { status: "unavailable" };
  }
}

function nextWithSession(request: NextRequest, session: RefreshedSession) {
  const headers = new Headers(request.headers);
  const cookies = request.cookies
    .getAll()
    .filter(({ name }) => name !== ACCESS_COOKIE && name !== REFRESH_COOKIE)
    .map(({ name, value }) => `${name}=${value}`);
  cookies.push(`${ACCESS_COOKIE}=${session.accessToken}`);
  cookies.push(`${REFRESH_COOKIE}=${session.refreshToken}`);
  headers.set("cookie", cookies.join("; "));
  return NextResponse.next({ request: { headers } });
}

function nextWithoutAccess(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set(
    "cookie",
    request.cookies
      .getAll()
      .filter(({ name }) => name !== ACCESS_COOKIE)
      .map(({ name, value }) => `${name}=${value}`)
      .join("; "),
  );
  const response = NextResponse.next({ request: { headers } });
  response.cookies.delete(ACCESS_COOKIE);
  return response;
}

function writeSessionCookies(
  response: NextResponse,
  session: RefreshedSession,
  persistent: boolean,
) {
  const options = sessionCookieOptions(process.env.NODE_ENV === "production");
  response.cookies.set(ACCESS_COOKIE, session.accessToken, {
    ...options,
    maxAge: ACCESS_TOKEN_MAX_AGE,
  });
  response.cookies.set(REFRESH_COOKIE, session.refreshToken, {
    ...options,
    ...(persistent ? { maxAge: REFRESH_TOKEN_MAX_AGE } : {}),
  });
  if (persistent) {
    response.cookies.set(PERSISTENT_SESSION_COOKIE, "1", {
      ...options,
      maxAge: REFRESH_TOKEN_MAX_AGE,
    });
  }
}

function clearSessionCookies(response: NextResponse) {
  response.cookies.delete(ACCESS_COOKIE);
  response.cookies.delete(REFRESH_COOKIE);
  response.cookies.delete(PERSISTENT_SESSION_COOKIE);
}

function redirectToLogin(
  request: NextRequest,
  returnTo: string,
  reason?: "unavailable",
) {
  const login = new URL("/login", request.url);
  login.searchParams.set("returnTo", safeReturnTo(returnTo));
  if (reason) login.searchParams.set("reason", reason);
  return NextResponse.redirect(login);
}
