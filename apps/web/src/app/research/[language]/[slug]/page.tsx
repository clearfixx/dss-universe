import type { Metadata } from "next";
import Link from "next/link";
import Image from "next/image";
import { notFound, redirect } from "next/navigation";

import { DssApplicationShell } from "@/components/shell/session-application-shell";
import { Button } from "@/components/ui/button";
import { siteConfig } from "@/config/site.config";
import { loadSessionViewer } from "@/features/auth/session-data";
import { EditorDocumentView } from "@/features/editor/editor-document-view";
import {
  startResearchDraft,
  setResearchSubscription,
} from "@/features/research/research-actions";
import {
  loadResearchInteractions,
  loadResearchInteractionSettings,
  loadResearchInternalLinks,
  loadResearchAudience,
  loadResearchPage,
  loadResearchPageContributors,
  loadResearchRelated,
  loadResearchReplies,
  loadResearchSubscribed,
  loadResearchViewerCapabilities,
  RESEARCH_CONTRIBUTOR_PAGE_SIZE,
} from "@/features/research/research-data";
import { ResearchInteractions } from "@/features/research/research-interactions";
import { ResearchSettings } from "@/features/research/research-settings";

type Props = {
  params: Promise<{ language: string; slug: string }>;
  searchParams: Promise<{
    commentsPage?: string;
    thread?: string;
    replyPage?: string;
    contributorPage?: string;
  }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { language, slug } = await params;
  const page = await loadResearchPage(language, slug);
  if (!page) return { title: "Сторінку не знайдено | DSS Universe" };
  const url = new URL(
    `/research/${page.language}/${page.slug}`,
    siteConfig.url,
  ).toString();
  return {
    title: `${page.title} | Research Lab`,
    description: page.summary || undefined,
    robots: { index: page.indexable, follow: page.indexable },
    alternates: { canonical: url },
    openGraph: {
      title: page.title,
      description: page.summary || undefined,
      url,
      type: "article",
    },
  };
}

export default async function ResearchArticlePage({
  params,
  searchParams,
}: Props) {
  const { language, slug } = await params;
  const query = await searchParams;
  const commentsPage = Math.max(
    1,
    Number.parseInt(query.commentsPage ?? "1", 10) || 1,
  );
  const replyPage = Math.max(
    1,
    Number.parseInt(query.replyPage ?? "1", 10) || 1,
  );
  const contributorPage = Math.max(
    1,
    Number.parseInt(query.contributorPage ?? "1", 10) || 1,
  );
  const page = await loadResearchPage(language, slug);
  if (!page) notFound();
  const viewer = await loadSessionViewer();
  const capabilities = viewer ? await loadResearchViewerCapabilities() : null;
  const [
    related,
    subscribed,
    interactions,
    replies,
    settings,
    interactionSettings,
    internalLinks,
    contributors,
  ] = await Promise.all([
    loadResearchRelated(page.id).catch(() => []),
    viewer ? loadResearchSubscribed(page.id).catch(() => false) : false,
    loadResearchInteractions(page.interactionTargetId, commentsPage).catch(
      () => null,
    ),
    viewer && query.thread
      ? loadResearchReplies(
          page.interactionTargetId,
          query.thread,
          replyPage,
        ).catch(() => null)
      : null,
    capabilities?.canModerate
      ? loadResearchAudience(page.id).catch(() => null)
      : null,
    capabilities?.canModerate
      ? loadResearchInteractionSettings(page.id).catch(() => null)
      : null,
    loadResearchInternalLinks(page.id).catch(() => []),
    loadResearchPageContributors(page.id, contributorPage).catch(() => null),
  ]);
  const canonical = `/research/${encodeURIComponent(page.language)}/${encodeURIComponent(page.slug)}`;
  const contributorHref = (targetPage: number) => {
    const params = new URLSearchParams();
    if (query.commentsPage) params.set("commentsPage", query.commentsPage);
    if (query.thread) params.set("thread", query.thread);
    if (query.replyPage) params.set("replyPage", query.replyPage);
    if (targetPage > 1) params.set("contributorPage", String(targetPage));
    return `${canonical}${params.size ? `?${params.toString()}` : ""}#contributors`;
  };
  const beginEdit = async () => {
    "use server";
    await startResearchDraft(page.id);
    redirect(`/research/drafts/${page.id}`);
  };
  const toggleSubscription = async () => {
    "use server";
    await setResearchSubscription(page.id, !subscribed);
  };

  return (
    <DssApplicationShell pageTitle={{ pathname: canonical, title: page.title }}>
      <div className="mx-auto max-w-5xl space-y-7">
        <nav aria-label="Research Lab" className="text-sm text-slate-400">
          <Link href="/research" className="hover:text-cyan-300">
            Research Lab
          </Link>{" "}
          / {page.title}
        </nav>
        <article className="space-y-6">
          <header className="space-y-3 border-b border-white/10 pb-6">
            {page.coverMediaId ? (
              <Image
                src={`/research/files/${encodeURIComponent(page.id)}/${encodeURIComponent(page.coverMediaId)}`}
                alt={`Обкладинка: ${page.title}`}
                width={1200}
                height={630}
                unoptimized
                className="aspect-[12/6.3] w-full rounded-2xl object-cover"
              />
            ) : null}
            {page.primaryCategory ? (
              <p className="text-sm text-cyan-300">
                {page.primaryCategory.name}
              </p>
            ) : null}
            <h1 className="text-3xl font-semibold sm:text-4xl">{page.title}</h1>
            {page.summary ? (
              <p className="max-w-3xl text-lg text-slate-300">{page.summary}</p>
            ) : null}
            {page.state === "ARCHIVED" ? (
              <p className="text-sm text-amber-300">Архівна сторінка</p>
            ) : null}
            <div className="flex flex-wrap gap-2 text-xs text-slate-400">
              {page.tags.map((tag) => (
                <span
                  key={tag.id}
                  className="rounded-full border border-white/10 px-3 py-1"
                >
                  #{tag.name}
                </span>
              ))}
              {page.technologies.map((item) => (
                <span
                  key={item.id}
                  className="rounded-full border border-white/10 px-3 py-1"
                >
                  {item.name}
                </span>
              ))}
            </div>
          </header>
          <EditorDocumentView
            documentJson={page.documentJson}
            fileUrl={(mediaId) =>
              `/research/files/${encodeURIComponent(page.id)}/${encodeURIComponent(mediaId)}`
            }
          />
        </article>
        <div className="flex flex-wrap gap-3 border-t border-white/10 pt-6">
          <Button asChild variant="outline">
            <Link href={`${canonical}/history`}>Історія правок</Link>
          </Button>
          {viewer ? (
            <>
              <form action={beginEdit}>
                <Button type="submit">Запропонувати правку</Button>
              </form>
              <form action={toggleSubscription}>
                <Button type="submit" variant="outline">
                  {subscribed ? "Відписатися" : "Стежити за сторінкою"}
                </Button>
              </form>
            </>
          ) : (
            <Button asChild variant="outline">
              <Link href={`/login?returnTo=${encodeURIComponent(canonical)}`}>
                Увійти для правки
              </Link>
            </Button>
          )}
        </div>
        {related.length ? (
          <section aria-label="Пов’язані статті" className="space-y-3">
            <h2 className="text-xl font-semibold">Пов’язані статті</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {related.map((item) => (
                <li key={item.id}>
                  <Link
                    className="block rounded-xl border border-white/10 p-4 text-cyan-200 hover:border-cyan-400/50"
                    href={`/research/${item.language}/${item.slug}`}
                  >
                    {item.title}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {internalLinks.length ? (
          <section aria-label="Внутрішні посилання" className="space-y-3">
            <h2 className="text-xl font-semibold">Посилання в Research Lab</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {internalLinks.map((link) => (
                <li key={link.id}>
                  <Link
                    className="block rounded-xl border border-border p-4 text-link hover:bg-secondary"
                    href={`/research/${encodeURIComponent(link.target.language)}/${encodeURIComponent(link.target.slug)}`}
                  >
                    <span className="block text-xs text-muted-foreground">
                      {link.type === "PREREQUISITE"
                        ? "Передумова"
                        : link.type === "CONTEXTUAL"
                          ? "У контексті"
                          : link.type === "SEE_ALSO"
                            ? "Дивіться також"
                            : "Пов’язана сторінка"}
                    </span>
                    <span className="font-medium">{link.target.title}</span>
                    {link.anchorText !== link.target.title ? (
                      <span className="mt-1 block text-sm text-muted-foreground">
                        {link.anchorText}
                      </span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        {contributors?.total ? (
          <section
            id="contributors"
            aria-label="Учасники правок"
            className="space-y-3"
          >
            <h2 className="text-xl font-semibold">Учасники правок</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {contributors.items.map((contributor) => (
                <li
                  key={contributor.contributorId}
                  className="rounded-xl border border-border p-4"
                >
                  <span className="font-medium">
                    {contributor.profile?.displayName ||
                      contributor.profile?.username ||
                      "Учасник"}
                  </span>
                  <span className="ml-2 text-sm text-muted-foreground">
                    Прийнятих правок: {contributor.acceptedRevisionCount}
                  </span>
                </li>
              ))}
            </ul>
            {contributors.total > RESEARCH_CONTRIBUTOR_PAGE_SIZE ? (
              <nav
                aria-label="Сторінки учасників"
                className="flex gap-4 text-sm"
              >
                {contributorPage > 1 ? (
                  <Link
                    className="text-link hover:underline"
                    href={contributorHref(contributorPage - 1)}
                  >
                    Попередні
                  </Link>
                ) : null}
                {contributorPage * RESEARCH_CONTRIBUTOR_PAGE_SIZE <
                contributors.total ? (
                  <Link
                    className="text-link hover:underline"
                    href={contributorHref(contributorPage + 1)}
                  >
                    Наступні
                  </Link>
                ) : null}
              </nav>
            ) : null}
          </section>
        ) : null}
        {interactions ? (
          <ResearchInteractions
            targetId={page.interactionTargetId}
            path={canonical}
            viewer={Boolean(viewer)}
            allowComments={page.allowComments}
            allowRating={page.allowRating}
            initial={interactions}
            commentsPage={commentsPage}
            selectedThread={query.thread ?? null}
            replies={replies}
            replyPage={replyPage}
          />
        ) : null}
        {settings ? (
          <ResearchSettings
            pageId={page.id}
            initial={settings}
            interactionSettings={interactionSettings}
          />
        ) : null}
      </div>
    </DssApplicationShell>
  );
}
