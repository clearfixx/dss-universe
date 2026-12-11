import { cookies } from "next/headers";
import { siteConfig } from "@/config/site.config";

type Context = { params: Promise<{ messageId: string; mediaId: string }> };

export async function GET(
  _request: Request,
  { params }: Context,
): Promise<Response> {
  const { messageId, mediaId } = await params;
  const token = (await cookies()).get("dss_access_token")?.value;
  if (!token) return new Response(null, { status: 404 });
  try {
    const upstream = await fetch(
      `${siteConfig.apiUrl}/communications/messages/${encodeURIComponent(messageId)}/attachments/${encodeURIComponent(mediaId)}`,
      {
        headers: { authorization: `Bearer ${token}` },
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
