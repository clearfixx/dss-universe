import { siteConfig } from "@/config/site.config";
import { goHref, LINK_REL } from "@/features/editor/editor-links";

export type NewsVideo =
  | { kind: "file"; src: string }
  | { kind: "external"; href: string };

/** The video a Video News item carries, when its template has one. */
export function newsVideoFrom(templateDataJson: string): NewsVideo | null {
  try {
    const template = JSON.parse(templateDataJson) as {
      sourceType?: unknown;
      mediaId?: unknown;
      url?: unknown;
    };
    if (template.sourceType === "DSS_MEDIA" && typeof template.mediaId === "string") {
      if (!/^[0-9a-f-]{36}$/i.test(template.mediaId)) return null;
      const origin = new URL(siteConfig.apiUrl).origin;
      return {
        kind: "file",
        src: `${origin}/api/media/public/${template.mediaId}/original`,
      };
    }
    if (template.sourceType === "EXTERNAL_URL" && typeof template.url === "string") {
      // External video leaves through the same /go page as any outside link.
      return { kind: "external", href: goHref(template.url) };
    }
    return null;
  } catch {
    return null;
  }
}

export function NewsVideoBlock({ video }: { video: NewsVideo }) {
  if (video.kind === "file") {
    return (
      <video
        src={video.src}
        controls
        preload="metadata"
        className="mb-6 w-full rounded-card border border-border"
      />
    );
  }
  return (
    <p className="mb-6">
      <a
        href={video.href}
        rel={LINK_REL}
        className="text-link underline underline-offset-4"
      >
        Дивитися відео
      </a>
    </p>
  );
}
