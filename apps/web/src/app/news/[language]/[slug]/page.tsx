import { ArrowLeft, ArrowRight, MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { DesignScope } from "@/components/ui/design-scope";
import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { Badge } from "@/components/ui/badge";
import {
  loadFullNews,
  loadNewsComments,
  loadNewsNavigation,
} from "@/features/news/news-data";
import { loadAdminCommandDeckAccess } from "@/features/auth/admin-access";
import { loadSessionViewer } from "@/features/auth/session-data";
import { ForumNewsDiscussion } from "@/features/forum/forum-news-discussion";
import { NewsComments } from "@/features/news/news-comments";
import { NewsDocument } from "@/features/news/news-document";
import { NewsEngagement } from "@/features/news/news-engagement";
import { NewsAttachments } from "@/features/news/news-attachments";
import { newsCoverUrl } from "@/features/news/news-cover";
import { contentsLinks, manualContents } from "@/features/news/news-contents";
import { NewsVideoBlock, newsVideoFrom } from "@/features/news/news-video";
import { loadForumGates } from "@/features/forum/forum-data";
import { ForumGates } from "@/features/forum/forum-gate-notice";
import { NewsAudience } from "@/features/news/news-audience";
import { siteConfig } from "@/config/site.config";

type Props = { params: Promise<{ language: string; slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { language, slug } = await params;
  const article = await loadFullNews(language, slug);
  if (!article) return { title: "Новину не знайдено | DSS Universe" };
  const canonical = `/news/${article.language}/${article.slug}`;
  return {
    title: `${article.title} | DSS Universe`,
    description: article.shortText,
    robots: { index: article.allowIndexing, follow: article.allowIndexing },
    alternates: { canonical },
    openGraph: {
      type: "article",
      url: canonical,
      title: article.title,
      description: article.shortText,
      publishedTime: String(article.displayPublishedAt),
      authors: [`/profile/${article.author.username}`],
      tags: article.tags.map((tag) => tag.name),
      locale: article.language,
      siteName: siteConfig.name,
    },
    twitter: {
      card: "summary_large_image",
      title: article.title,
      description: article.shortText,
    },
  };
}

/** The credit line the author entered; anything malformed is left unshown. */
function newsSource(templateDataJson: string): string | null {
  try {
    const parsed = JSON.parse(templateDataJson) as { source?: unknown };
    return typeof parsed.source === "string" && parsed.source.trim()
      ? parsed.source.trim()
      : null;
  } catch {
    return null;
  }
}

const dateFormatter = new Intl.DateTimeFormat("uk-UA", {
  dateStyle: "long",
  timeStyle: "short",
});

export default async function FullNewsRoute({ params }: Props) {
  const { language, slug } = await params;
  const article = await loadFullNews(language, slug);
  if (!article) notFound();
  const [navigation, comments, viewer, gates] = await Promise.all([
    loadNewsNavigation(article.id),
    article.allowComments ? loadNewsComments(article.id, 1) : null,
    loadSessionViewer(),
    loadForumGates(article.lockedAttachmentGateIds),
  ]);
  const cover = article.coverMediaId ? newsCoverUrl(article.coverMediaId) : null;
  const video = newsVideoFrom(article.templateDataJson);
  const contents = contentsLinks(
    manualContents(article.templateDataJson),
    article.documentJson,
  );
  // P1 A12: the author or administrators may link the forum discussion; the
  // API re-checks (author or category moderator).
  const canLinkDiscussion =
    viewer !== null &&
    (viewer.username === article.author.username ||
      (await loadAdminCommandDeckAccess()));
  const articlePath = `/news/${article.language}/${article.slug}`;
  const structuredData = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: article.title,
    description: article.shortText,
    datePublished: String(article.displayPublishedAt),
    inLanguage: article.language,
    mainEntityOfPage: new URL(articlePath, siteConfig.url).toString(),
    author: {
      "@type": "Person",
      name: article.author.displayName ?? article.author.username,
      url: new URL(
        `/profile/${article.author.username}`,
        siteConfig.url,
      ).toString(),
    },
    publisher: { "@type": "Organization", name: siteConfig.name },
    keywords: article.tags.map((tag) => tag.name).join(", "),
  };

  return (
    <DssApplicationShell
      pageTitle={{ pathname: articlePath, title: article.title }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c"),
        }}
      />
      <DesignScope revision="kanagawa" className="mx-auto max-w-6xl">
      <article className="space-y-8">
        <Link
          href="/news"
          className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-link"
        >
          <ArrowLeft className="size-4" />
          Усі новини
        </Link>
        <header className="space-y-6">
          <div className="flex flex-wrap gap-2">
            <Badge variant="secondary">{article.postType}</Badge>
            {article.primaryCategory ? (
              <Badge variant="outline">{article.primaryCategory.name}</Badge>
            ) : null}
            {article.featured ? (
              <Badge variant="warning">Featured</Badge>
            ) : null}
          </div>
          <h1 className="max-w-5xl font-heading text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {article.title}
          </h1>
          <p className="max-w-3xl text-lg leading-7 text-muted-foreground">
            {article.shortText}
          </p>
          <div className="flex flex-wrap items-center gap-4 border-y border-border py-4 text-sm text-muted-foreground">
            <Link
              href={`/profile/${article.author.username}`}
              className="font-medium text-foreground hover:text-link"
            >
              {article.author.displayName ?? article.author.username}
            </Link>
            <time dateTime={String(article.displayPublishedAt)}>
              {dateFormatter.format(
                new Date(String(article.displayPublishedAt)),
              )}
            </time>
            <span className="flex items-center gap-1">
              <MessageCircle className="size-4" />
              {article.engagement.commentCount}
            </span>
          </div>
          <NewsEngagement
            articleId={article.id}
            interactionTargetId={article.interactionTargetId}
            articlePath={articlePath}
            enabled={article.allowRating}
            initial={article.engagement}
          />
        </header>
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={cover}
            alt=""
            className="aspect-[21/9] w-full rounded-card border border-border object-cover"
          />
        ) : (
          <div className="relative aspect-[21/9] overflow-hidden rounded-card border border-border bg-[radial-gradient(circle_at_50%_45%,rgba(34,211,238,.35),transparent_15%),radial-gradient(circle_at_35%_65%,rgba(124,58,237,.32),transparent_30%),linear-gradient(145deg,#09152c,#050713)]">
            <div className="absolute inset-0 opacity-50 [background-image:radial-gradient(circle,rgba(255,255,255,.9)_0_1px,transparent_1px)] [background-size:37px_37px]" />
          </div>
        )}
        <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_18rem]">
          <div className="rounded-card border border-border bg-card p-4 sm:p-8">
            {video ? <NewsVideoBlock video={video} /> : null}
            {article.shortDocumentJson ? (
              <div className="mb-6 text-lg leading-relaxed">
                <ForumGates signedIn={viewer !== null} byId={gates}>
                  <NewsDocument documentJson={article.shortDocumentJson} />
                </ForumGates>
              </div>
            ) : null}
            {newsSource(article.templateDataJson) ? (
              <p className="mb-4 text-sm text-muted-foreground">
                Джерело: {newsSource(article.templateDataJson)}
              </p>
            ) : null}
            <ForumGates signedIn={viewer !== null} byId={gates}>
              <NewsDocument documentJson={article.documentJson} />
              <NewsAttachments
                items={article.attachments}
                lockedGateIds={article.lockedAttachmentGateIds}
              />
            </ForumGates>
          </div>
          <aside className="space-y-6">
            {contents.length ? (
              <section className="rounded-card border border-border bg-card p-5">
                <h2 className="mb-3 font-semibold">Зміст</h2>
                <ol className="space-y-2 text-sm">
                  {contents.map((item) => (
                    <li key={item.anchor}>
                      <a href={`#${item.anchor}`} className="text-link hover:underline">
                        {item.title}
                      </a>
                    </li>
                  ))}
                </ol>
              </section>
            ) : null}
            <section className="rounded-card border border-border bg-card p-5">
              <h2 className="mb-3 font-semibold">Теги</h2>
              <div className="flex flex-wrap gap-2">
                {article.tags.map((tag) => (
                  <Link key={tag.id} href={`/news?tag=${tag.slug}`}>
                    <Badge variant="outline">#{tag.name}</Badge>
                  </Link>
                ))}
              </div>
            </section>
            {article.related.length ? (
              <section className="rounded-card border border-border bg-card p-5">
                <h2 className="mb-4 font-semibold">Пов’язані сигнали</h2>
                <div className="space-y-4">
                  {article.related.map((item) => (
                    <Link
                      key={item.id}
                      href={`/news/${item.language}/${item.slug}`}
                      className="block border-b border-border pb-4 last:border-0 last:pb-0"
                    >
                      <span className="text-xs uppercase tracking-wide text-link">
                        {item.anchorText}
                      </span>
                      <p className="mt-1 font-medium leading-5 hover:text-link">
                        {item.title}
                      </p>
                    </Link>
                  ))}
                </div>
              </section>
            ) : null}
          </aside>
        </div>
        <ForumNewsDiscussion
          articleId={article.id}
          articlePath={`/news/${article.language}/${article.slug}`}
          canLink={canLinkDiscussion}
        />
        <NewsAudience
          interactionTargetId={article.interactionTargetId}
          title={article.title}
          initialViewCount={article.engagement.viewCount ?? 0}
          initialSharing={article.sharing}
          sharingEnabled={article.allowSharing}
        />
        {comments ? (
          <NewsComments
            articleId={article.id}
            interactionTargetId={article.interactionTargetId}
            articlePath={articlePath}
            initial={comments.newsComments}
            mode={comments.newsSettings.commentsPaginationMode}
            threshold={comments.newsSettings.commentsPaginationThreshold}
          />
        ) : null}
        <nav
          aria-label="Сусідні новини"
          className="grid gap-4 border-t border-border pt-8 md:grid-cols-2"
        >
          {navigation.previous ? (
            <Link
              href={`/news/${navigation.previous.language}/${navigation.previous.slug}`}
              className="rounded-card border border-border p-5 transition-colors motion-reduce:transition-none hover:bg-secondary"
            >
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <ArrowLeft className="size-3" />
                Попередня новина
              </span>
              <p className="mt-2 font-semibold">{navigation.previous.title}</p>
            </Link>
          ) : (
            <div />
          )}
          {navigation.next ? (
            <Link
              href={`/news/${navigation.next.language}/${navigation.next.slug}`}
              className="rounded-card border border-border p-5 text-right transition-colors motion-reduce:transition-none hover:bg-secondary"
            >
              <span className="flex items-center justify-end gap-2 text-xs text-muted-foreground">
                Наступна новина
                <ArrowRight className="size-3" />
              </span>
              <p className="mt-2 font-semibold">{navigation.next.title}</p>
            </Link>
          ) : null}
        </nav>
      </article>
      </DesignScope>
    </DssApplicationShell>
  );
}
