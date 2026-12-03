import { siteConfig } from "@/config/site.config";

/** Public original of a News cover (policy news-cover is public). */
export function newsCoverUrl(mediaId: string): string | null {
  if (!/^[0-9a-f-]{36}$/i.test(mediaId)) return null;
  return `${new URL(siteConfig.apiUrl).origin}/api/media/public/${mediaId}/original`;
}
