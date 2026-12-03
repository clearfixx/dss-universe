import type { MetadataRoute } from "next";

import { loadPublishedStaticPageIndex } from "@/features/static-pages/static-page-data";
import { siteConfig } from "@/config/site.config";
import { loadPublicNewsCatalog } from "@/features/news/news-data";
import { loadResearchCatalog } from "@/features/research/research-data";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticEntries: MetadataRoute.Sitemap = [
    { url: siteConfig.url, changeFrequency: "daily", priority: 1 },
    {
      url: new URL("/news", siteConfig.url).toString(),
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: new URL("/research", siteConfig.url).toString(),
      changeFrequency: "daily",
      priority: 0.8,
    },
  ];
  // Static pages and News fail independently.
  const pageEntries = await loadPublishedStaticPageIndex()
    .then((pages) =>
      pages.map((page) => ({
        url: new URL(`/pages/${page.slug}`, siteConfig.url).toString(),
        lastModified: new Date(String(page.publishedAt)),
        changeFrequency: "monthly" as const,
        priority: 0.5,
      })),
    )
    .catch(() => []);
  const articles = new Map<
    string,
    { language: string; slug: string; displayPublishedAt: unknown }
  >();
  const research = new Map<
    string,
    { language: string; slug: string; updatedAt: unknown }
  >();
  try {
    let after: string | undefined;
    let batch: Awaited<
      ReturnType<typeof loadResearchCatalog>
    >["researchSitemap"];
    do {
      const result = await loadResearchCatalog(after);
      batch = result.researchSitemap;
      for (const page of batch) research.set(page.id, page);
      after = batch.at(-1)?.id;
    } while (batch.length === 50 && after);
  } catch {
    // Research pages fail independently of static pages and News.
  }
  try {
    let page = 1;
    let totalPages = 1;
    do {
      const result = await loadPublicNewsCatalog({ page, pageSize: 100 });
      totalPages = result.news.totalPages;
      for (const article of [
        ...result.news.pinnedItems,
        ...result.news.items,
      ]) {
        articles.set(article.id, article);
      }
      page += 1;
    } while (page <= totalPages);
  } catch {
    return [
      ...staticEntries,
      ...pageEntries,
      ...[...research.values()].map((page) => ({
        url: new URL(
          `/research/${page.language}/${page.slug}`,
          siteConfig.url,
        ).toString(),
        lastModified: new Date(String(page.updatedAt)),
        changeFrequency: "weekly" as const,
        priority: 0.7,
      })),
    ];
  }
  return [
    ...staticEntries,
    ...pageEntries,
    ...[...research.values()].map((page) => ({
      url: new URL(
        `/research/${page.language}/${page.slug}`,
        siteConfig.url,
      ).toString(),
      lastModified: new Date(String(page.updatedAt)),
      changeFrequency: "weekly" as const,
      priority: 0.7,
    })),
    ...[...articles.values()].map((article) => ({
      url: new URL(
        `/news/${article.language}/${article.slug}`,
        siteConfig.url,
      ).toString(),
      lastModified: new Date(String(article.displayPublishedAt)),
      changeFrequency: "weekly" as const,
      priority: 0.8,
    })),
  ];
}
