import { cookies } from "next/headers";

import { siteConfig } from "@/config/site.config";

type Context = { params: Promise<{ pageId: string; mediaId: string }> };

export async function GET(
  _request: Request,
  { params }: Context,
): Promise<Response> {
  const { pageId, mediaId } = await params;
  const token = (await cookies()).get("dss_access_token")?.value;
  try {
    const upstream = await fetch(
      `${siteConfig.apiUrl}/research-lab/pages/${encodeURIComponent(pageId)}/files/${encodeURIComponent(mediaId)}`,
      {
        headers: token ? { authorization: `Bearer ${token}` } : undefined,
        cache: "no-store",
        signal: AbortSignal.timeout(60_000),
      },
    );
    if (!upstream.ok || !upstream.body)
      return new Response(null, { status: 404 });
    const headers = new Headers({
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    });
    for (const name of ["content-type", "content-disposition", "etag"])
      if (upstream.headers.has(name))
        headers.set(name, upstream.headers.get(name)!);
    return new Response(upstream.body, { status: 200, headers });
  } catch {
    return new Response(null, { status: 502 });
  }
}
