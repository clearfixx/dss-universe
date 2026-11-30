/**
 * ===============================================================
 * 🚀 DSS Universe
 * 📦 Module: Web Presence
 * 📄 File: apps/web/src/app/presence/route.ts
 *
 * 🎯 Purpose:
 * Receives the browser's presence signal and passes it to the API with the
 * visitor's cookie and user agent.
 *
 * ⚠️ Important:
 * Server renders call the API without this cookie, so only real browsers
 * are counted as guests. A route handler, not a server action: setting the
 * cookie must not re-render the page.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";

import { siteConfig } from "@/config/site.config";

const COOKIE = "dss_presence";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_AGE_SECONDS = 300;

export async function POST(request: NextRequest) {
  // Only this site's pages may signal presence.
  if (request.headers.get("sec-fetch-site") === "cross-site") {
    return new NextResponse(null, { status: 403 });
  }
  const jar = await cookies();
  const known = jar.get(COOKIE)?.value;
  const visitor = known && UUID.test(known) ? known : crypto.randomUUID();
  const token = jar.get("dss_access_token")?.value;
  await fetch(siteConfig.graphqlUrl, {
    method: "POST",
    cache: "no-store",
    signal: AbortSignal.timeout(5_000),
    headers: {
      "content-type": "application/json",
      cookie: `${COOKIE}=${visitor}`,
      "user-agent": request.headers.get("user-agent") ?? "unknown",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify({ query: "mutation { touchPresence }" }),
  }).catch(() => null);
  const response = new NextResponse(null, { status: 204 });
  response.cookies.set(COOKIE, visitor, {
    httpOnly: true,
    sameSite: "lax",
    secure: request.nextUrl.protocol === "https:",
    maxAge: MAX_AGE_SECONDS,
    path: "/",
  });
  return response;
}
