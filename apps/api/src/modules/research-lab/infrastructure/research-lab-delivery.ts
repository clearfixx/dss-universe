import { researchExcerpt } from './research-excerpt';
import {
  collectEditorMediaIds,
  projectEditorPublicSearch,
  type EditorDocument,
} from '@dss/editor';
import { Inject, Injectable } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { PrismaService } from '@api/core/database';
import {
  EDITOR_VIEWER_DOCUMENT_PROJECTOR,
  type EditorViewerDocumentProjector,
} from '@api/modules/editor';
import {
  RESEARCH_LAB_AUTHORITY_DECISIONS,
  type ResearchLabAuthorityDecisions,
} from '../contracts/research-lab-authority.contract';
import { researchAudience } from './research-audience';
import type {
  ResearchActivityPublicationRef,
  ResearchActivityVisibility,
} from '../contracts/research-activity-visibility';
import type {
  ResearchReviewRef,
  ResearchReviewVisibility,
} from '../contracts/research-review-visibility';
import {
  RESEARCH_LAB_MEDIA,
  type ResearchLabMedia,
} from './research-lab-media.port';
import {
  PUBLIC_PROFILE_SUMMARY_READER,
  type PublicProfileSummaryReader,
} from '@api/modules/users';

@Injectable()
export class ResearchLabDelivery
  implements ResearchActivityVisibility, ResearchReviewVisibility
{
  constructor(
    private readonly prisma: PrismaService,
    @Inject(RESEARCH_LAB_AUTHORITY_DECISIONS)
    private readonly authority: ResearchLabAuthorityDecisions,
    @Inject(EDITOR_VIEWER_DOCUMENT_PROJECTOR)
    private readonly editor: EditorViewerDocumentProjector,
    @Inject(RESEARCH_LAB_MEDIA)
    private readonly media: ResearchLabMedia,
    @Inject(PUBLIC_PROFILE_SUMMARY_READER)
    private readonly profiles: PublicProfileSummaryReader,
  ) {}

  async visiblePublications(
    viewerId: string | null,
    references: readonly ResearchActivityPublicationRef[],
  ): Promise<ReadonlySet<string>> {
    if (references.length === 0) return new Set<string>();
    const scope = await this.scope(viewerId);
    const ids = [...new Set(references.map((reference) => reference.pageId))];
    const pages = await this.prisma.researchPage.findMany({
      where: { ...scope.where, state: 'ACTIVE', id: { in: ids } },
      select: {
        id: true,
        publicationFacts: {
          orderBy: { sequence: 'desc' },
          take: 1,
          select: { id: true, action: true },
        },
      },
    });
    const latest = new Map(
      pages.map((page) => [page.id, page.publicationFacts[0]]),
    );
    return new Set(
      references
        .filter((reference) => {
          const fact = latest.get(reference.pageId);
          return fact?.action === 'QUALIFY' && fact.id === reference.factId;
        })
        .map((reference) => `${reference.pageId}:${reference.factId}`),
    );
  }

  async visibleDecisions(
    viewerId: string,
    references: readonly ResearchReviewRef[],
  ): Promise<ReadonlySet<string>> {
    if (references.length === 0) return new Set<string>();
    const facts = await this.authority.viewerFacts(viewerId, new Date());
    if (!facts.authenticated) return new Set<string>();
    const revisions = await this.prisma.researchRevision.findMany({
      where: {
        authorId: viewerId,
        id: { in: [...new Set(references.map((ref) => ref.revisionId))] },
        page: {
          state: { in: ['DRAFT', 'ACTIVE', 'ARCHIVED'] },
          ...researchAudience(facts.groups, true),
        },
      },
      select: { id: true, pageId: true },
    });
    const owned = new Set(revisions.map((row) => `${row.pageId}:${row.id}`));
    return new Set(
      references
        .map((row) => `${row.pageId}:${row.revisionId}`)
        .filter((key) => owned.has(key)),
    );
  }

  async publishedFile(
    viewerId: string | null,
    pageId: string,
    mediaId: string,
  ) {
    const page = await this.page(viewerId, { id: pageId });
    if (!page) return null;
    const visibleIds = collectEditorMediaIds(
      JSON.parse(page.documentJson) as EditorDocument,
    );
    if (page.coverMediaId !== mediaId && !visibleIds.includes(mediaId))
      return null;
    return this.media.openRevision(page.revisionId, mediaId);
  }

  async categories() {
    const categories = await this.prisma.researchCategory.findMany({
      select: {
        id: true,
        parentId: true,
        name: true,
        slug: true,
        description: true,
        sortOrder: true,
      },
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { id: 'asc' }],
    });
    const byId = new Map(categories.map((category) => [category.id, category]));
    return categories.filter((category) => {
      const visited = new Set<string>();
      let current = category;
      while (current.parentId) {
        if (visited.has(current.id)) return false;
        visited.add(current.id);
        const parent = byId.get(current.parentId);
        if (!parent) return false;
        current = parent;
      }
      return true;
    });
  }

  async navigation(viewerId: string | null, language: string) {
    const [nodes, categories, manuals, collections, scope] = await Promise.all([
      this.prisma.researchNavigationNode.findMany({
        where: { language },
        orderBy: [{ position: 'asc' }, { id: 'asc' }],
      }),
      this.categories(),
      this.manuals(viewerId),
      this.collections(viewerId),
      this.scope(viewerId),
    ]);
    const pages = await this.prisma.researchPage.findMany({
      where: {
        ...scope.where,
        state: 'ACTIVE',
        language,
        id: { in: nodes.flatMap((node) => (node.pageId ? [node.pageId] : [])) },
      },
      select: {
        id: true,
        slug: true,
        publishedRevision: { select: { title: true } },
      },
    });
    const categoryById = new Map(categories.map((item) => [item.id, item]));
    const manualById = new Map(
      manuals
        .filter((item) => item.language === language)
        .map((item) => [item.id, item]),
    );
    const collectionById = new Map(
      collections
        .filter((item) => item.language === language)
        .map((item) => [item.id, item]),
    );
    const pageById = new Map(pages.map((item) => [item.id, item]));
    const visible = nodes.flatMap((node) => {
      const target = node.categoryId
        ? categoryById.get(node.categoryId)
        : node.manualId
          ? manualById.get(node.manualId)
          : node.collectionId
            ? collectionById.get(node.collectionId)
            : node.pageId
              ? pageById.get(node.pageId)
              : null;
      if (!target) return [];
      return [
        {
          id: node.id,
          parentId: node.parentId,
          position: node.position,
          targetKind: node.categoryId
            ? 'CATEGORY'
            : node.manualId
              ? 'MANUAL'
              : node.collectionId
                ? 'COLLECTION'
                : 'PAGE',
          targetId: target.id,
          slug: target.slug,
          title:
            'name' in target
              ? target.name
              : 'title' in target
                ? target.title
                : (target.publishedRevision?.title ?? ''),
        },
      ];
    });
    type NavigationTreeNode = (typeof visible)[number] & {
      children: NavigationTreeNode[];
    };
    const byId = new Map<string, NavigationTreeNode>(
      visible.map((node) => [node.id, { ...node, children: [] }]),
    );
    const roots: NavigationTreeNode[] = [];
    for (const node of byId.values()) {
      if (!node.parentId) roots.push(node);
      else byId.get(node.parentId)?.children.push(node);
    }
    return roots;
  }

  async manuals(viewerId: string | null) {
    const scope = await this.scope(viewerId);
    const where = { ...scope.where, state: 'ACTIVE' as const };
    return this.prisma.researchManual.findMany({
      where: { isActive: true, chapters: { some: { page: where } } },
      select: {
        id: true,
        language: true,
        slug: true,
        title: true,
        description: true,
        chapters: {
          where: { page: where },
          orderBy: [{ position: 'asc' }, { pageId: 'asc' }],
          select: {
            position: true,
            page: {
              select: {
                id: true,
                slug: true,
                publishedRevision: { select: { title: true } },
              },
            },
          },
        },
      },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    });
  }

  async collections(viewerId: string | null) {
    const scope = await this.scope(viewerId);
    const where = { ...scope.where, state: 'ACTIVE' as const };
    return this.prisma.researchCollection.findMany({
      where: { isActive: true, items: { some: { page: where } } },
      select: {
        id: true,
        language: true,
        slug: true,
        title: true,
        description: true,
        items: {
          where: { page: where },
          orderBy: [{ position: 'asc' }, { pageId: 'asc' }],
          select: {
            position: true,
            page: {
              select: {
                id: true,
                slug: true,
                publishedRevision: { select: { title: true } },
              },
            },
          },
        },
      },
      orderBy: [{ title: 'asc' }, { id: 'asc' }],
    });
  }

  async tags(viewerId: string | null) {
    const scope = await this.scope(viewerId);
    return this.prisma.researchTag.findMany({
      where: {
        pages: {
          some: {
            page: { ...scope.where, state: 'ACTIVE' },
          },
        },
      },
      select: { id: true, name: true, slug: true },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  async technologies(viewerId: string | null) {
    const scope = await this.scope(viewerId);
    return this.prisma.researchTechnology.findMany({
      where: {
        pages: {
          some: {
            page: { ...scope.where, state: 'ACTIVE' },
          },
        },
      },
      select: {
        id: true,
        name: true,
        slug: true,
        description: true,
        website: true,
      },
      orderBy: [{ name: 'asc' }, { id: 'asc' }],
    });
  }

  private async scope(viewerId: string | null) {
    const facts = await this.authority.viewerFacts(viewerId, new Date());
    const where: Prisma.ResearchPageWhereInput = {
      state: { in: ['ACTIVE', 'ARCHIVED'] },
      publishedRevision: { is: { state: 'PUBLISHED' } },
      ...researchAudience(facts.groups, facts.authenticated),
    };
    return { facts, where, viewerId: facts.authenticated ? viewerId : null };
  }

  async permits(
    pageId: string,
    targetId: string,
    viewerId: string | null,
    capability: 'READ' | 'COMMENT' | 'REACT' | 'BOOKMARK' | 'SHARE',
  ) {
    const scope = await this.scope(viewerId);
    const page = await this.prisma.researchPage.findFirst({
      where: { id: pageId, interactionTargetId: targetId, ...scope.where },
      select: { state: true, allowComments: true, allowRating: true },
    });
    if (!page) return false;
    if (capability === 'READ') return true;
    if (page.state !== 'ACTIVE') return false;
    switch (capability) {
      case 'COMMENT':
        return scope.facts.authenticated && page.allowComments;
      case 'REACT':
        return scope.facts.authenticated && page.allowRating;
      case 'BOOKMARK':
        return scope.facts.authenticated;
      case 'SHARE':
        return true;
      default:
        return false;
    }
  }
  async page(
    viewerId: string | null,
    key: { id: string } | { language: string; slug: string },
  ) {
    const scope = await this.scope(viewerId);
    const page = await this.prisma.researchPage.findFirst({
      where: {
        AND: [
          scope.where,
          'id' in key
            ? key
            : {
                language: key.language,
                OR: [
                  { slug: key.slug },
                  {
                    slugAliases: {
                      some: { language: key.language, slug: key.slug },
                    },
                  },
                ],
              },
        ],
      },
      select: {
        id: true,
        interactionTargetId: true,
        language: true,
        slug: true,
        state: true,
        allowComments: true,
        allowRating: true,
        allowIndexing: true,
        visibility: true,
        publicationGeneration: true,
        primaryCategory: {
          select: {
            id: true,
            parentId: true,
            name: true,
            slug: true,
            description: true,
            sortOrder: true,
          },
        },
        categories: {
          orderBy: [{ position: 'asc' }, { categoryId: 'asc' }],
          select: {
            category: {
              select: {
                id: true,
                parentId: true,
                name: true,
                slug: true,
                description: true,
                sortOrder: true,
              },
            },
          },
        },
        tags: {
          select: { tag: { select: { id: true, name: true, slug: true } } },
          orderBy: { tagId: 'asc' },
        },
        technologies: {
          select: {
            technology: {
              select: {
                id: true,
                name: true,
                slug: true,
                description: true,
                website: true,
              },
            },
          },
          orderBy: { technologyId: 'asc' },
        },
        publishedRevision: {
          select: {
            id: true,
            title: true,
            summary: true,
            document: true,
            state: true,
            coverMediaId: true,
          },
        },
      },
    });
    const revision = page?.publishedRevision;
    if (!page || revision?.state !== 'PUBLISHED') return null;
    const content = await this.editor.project(
      JSON.stringify(revision.document),
      scope.viewerId,
    );
    const visibleCategoryIds =
      page.primaryCategory || page.categories.length
        ? new Set((await this.categories()).map((category) => category.id))
        : new Set<string>();
    return {
      id: page.id,
      interactionTargetId: page.interactionTargetId,
      language: page.language,
      slug: page.slug,
      state: page.state,
      allowComments: page.allowComments,
      allowRating: page.allowRating,
      indexable:
        page.state === 'ACTIVE' &&
        page.visibility === 'PUBLIC' &&
        page.allowIndexing,
      generation: page.publicationGeneration,
      revisionId: revision.id,
      title: revision.title,
      summary: revision.summary,
      documentJson: content.documentJson,
      coverMediaId: revision.coverMediaId,
      tags: page.tags.map((link) => link.tag),
      technologies: page.technologies.map((link) => link.technology),
      primaryCategory:
        page.primaryCategory && visibleCategoryIds.has(page.primaryCategory.id)
          ? page.primaryCategory
          : null,
      categories: page.categories
        .map((link) => link.category)
        .filter((category) => visibleCategoryIds.has(category.id)),
    };
  }

  async publicIndex(input: { id: string } | { after?: string; limit: number }) {
    const entries: {
      id: string;
      language: string;
      slug: string;
      title: string;
      description: string;
      updatedAt: Date;
    }[] = [];
    return this.prisma.$transaction(
      async (tx) => {
        let after = 'after' in input ? input.after : undefined;
        const limit = 'limit' in input ? input.limit : 1;
        while (entries.length < limit) {
          const pages = await tx.researchPage.findMany({
            where: {
              state: 'ACTIVE',
              visibility: 'PUBLIC',
              allowIndexing: true,
              lastPublishedAt: { not: null },
              id: 'id' in input ? input.id : after ? { gt: after } : undefined,
              publishedRevision: { is: { state: 'PUBLISHED' } },
            },
            orderBy: { id: 'asc' },
            take: Math.min(limit, 64),
            select: {
              id: true,
              language: true,
              slug: true,
              lastPublishedAt: true,
              publishedRevision: {
                select: { title: true, summary: true, document: true },
              },
            },
          });
          for (const page of pages) {
            const revision = page.publishedRevision;
            if (!revision || !page.lastPublishedAt) continue;
            const projection = await this.editor.project(
              JSON.stringify(revision.document),
              null,
            );
            const body = projectEditorPublicSearch(
              JSON.parse(projection.documentJson) as EditorDocument,
            ).searchText;
            if (!body) continue;
            entries.push({
              id: page.id,
              language: page.language,
              slug: page.slug,
              title: revision.title,
              description: revision.summary || researchExcerpt(body),
              updatedAt: page.lastPublishedAt,
            });
            if (entries.length === limit) break;
          }
          if ('id' in input || pages.length < Math.min(limit, 64)) break;
          after = pages[pages.length - 1].id;
        }
        return entries;
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async catalog(
    viewerId: string | null,
    after: string | undefined,
    limit: number,
    categoryId?: string,
    tagId?: string,
    technologyId?: string,
  ) {
    const scope = await this.scope(viewerId);
    const pages = await this.prisma.researchPage.findMany({
      where: {
        AND: [
          scope.where,
          {
            state: 'ACTIVE',
            lastPublishedAt: { not: null },
            id: after ? { gt: after } : undefined,
            ...(categoryId
              ? {
                  OR: [
                    { primaryCategoryId: categoryId },
                    { categories: { some: { categoryId } } },
                  ],
                }
              : {}),
            tags: tagId ? { some: { tagId } } : undefined,
            technologies: technologyId ? { some: { technologyId } } : undefined,
          },
        ],
      },
      orderBy: { id: 'asc' },
      take: limit,
      select: {
        id: true,
        language: true,
        slug: true,
        lastPublishedAt: true,
        publishedRevision: { select: { title: true, summary: true } },
      },
    });
    return pages.flatMap((page) =>
      page.publishedRevision && page.lastPublishedAt
        ? [
            {
              id: page.id,
              language: page.language,
              slug: page.slug,
              title: page.publishedRevision.title,
              description: page.publishedRevision.summary,
              updatedAt: page.lastPublishedAt,
            },
          ]
        : [],
    );
  }
  async related(viewerId: string | null, pageId: string, limit: number) {
    const scope = await this.scope(viewerId);
    return this.prisma.$transaction(
      async (tx) => {
        const where = { ...scope.where, state: 'ACTIVE' as const };
        const source = await tx.researchPage.findFirst({
          where: { ...where, id: pageId },
          select: {
            primaryCategoryId: true,
            tags: { select: { tagId: true } },
            technologies: { select: { technologyId: true } },
            categories: { select: { categoryId: true } },
          },
        });
        if (!source) return [];
        const tags = source.tags.map((row) => row.tagId);
        const technologies = source.technologies.map((row) => row.technologyId);
        const categories = source.categories.map((row) => row.categoryId);
        if (source.primaryCategoryId) categories.push(source.primaryCategoryId);
        const rows = await tx.researchPage.findMany({
          where: {
            AND: [
              where,
              {
                id: { not: pageId },
                OR: [
                  { incomingLinks: { some: { sourcePageId: pageId } } },
                  { outgoingLinks: { some: { targetPageId: pageId } } },
                  { tags: { some: { tagId: { in: tags } } } },
                  {
                    technologies: {
                      some: { technologyId: { in: technologies } },
                    },
                  },
                  { primaryCategoryId: { in: categories } },
                  { categories: { some: { categoryId: { in: categories } } } },
                ],
              },
            ],
          },
          select: {
            id: true,
            language: true,
            slug: true,
            publishedRevision: { select: { title: true } },
            primaryCategoryId: true,
            categories: {
              where: { categoryId: { in: categories } },
              select: { categoryId: true },
            },
            _count: {
              select: {
                incomingLinks: { where: { sourcePageId: pageId } },
                outgoingLinks: { where: { targetPageId: pageId } },
                tags: { where: { tagId: { in: tags } } },
                technologies: { where: { technologyId: { in: technologies } } },
              },
            },
          },
        });
        return rows
          .flatMap((row) => {
            if (!row.publishedRevision) return [];
            const shared = new Set(
              row.categories.map((link) => link.categoryId),
            );
            if (
              row.primaryCategoryId &&
              categories.includes(row.primaryCategoryId)
            )
              shared.add(row.primaryCategoryId);
            const score =
              shared.size +
              Object.values(row._count).reduce((sum, count) => sum + count, 0);
            return [
              {
                id: row.id,
                language: row.language,
                slug: row.slug,
                title: row.publishedRevision.title,
                score,
              },
            ];
          })
          .sort((a, b) => b.score - a.score || a.id.localeCompare(b.id))
          .slice(0, limit);
      },
      { isolationLevel: 'RepeatableRead' },
    );
  }

  async internalLinks(viewerId: string | null, pageId: string) {
    const scope = await this.scope(viewerId);
    const where = { ...scope.where, state: 'ACTIVE' as const };
    const source = await this.prisma.researchPage.findFirst({
      where: { ...where, id: pageId },
      select: {
        outgoingLinks: {
          where: { targetPage: where },
          orderBy: [{ position: 'asc' }, { id: 'asc' }],
          select: {
            id: true,
            type: true,
            anchorText: true,
            position: true,
            targetPage: {
              select: {
                id: true,
                language: true,
                slug: true,
                publishedRevision: { select: { title: true } },
              },
            },
          },
        },
      },
    });
    if (!source) return [];
    return source.outgoingLinks.flatMap(({ targetPage, ...link }) =>
      targetPage.publishedRevision
        ? [
            {
              ...link,
              target: {
                ...targetPage,
                title: targetPage.publishedRevision.title,
              },
            },
          ]
        : [],
    );
  }

  async contributors(
    viewerId: string | null,
    pageId: string,
    offset: number,
    limit: number,
  ) {
    const scope = await this.scope(viewerId);
    const where: Prisma.ResearchPageContributorWhereInput = {
      pageId,
      page: scope.where,
    };
    const { total, rows } = await this.prisma.$transaction(
      async (tx) => ({
        total: await tx.researchPageContributor.count({ where }),
        rows: await tx.researchPageContributor.findMany({
          where,
          select: {
            contributorId: true,
            firstRevisionId: true,
            latestRevisionId: true,
            acceptedRevisionCount: true,
            firstAcceptedAt: true,
            lastAcceptedAt: true,
          },
          orderBy: [
            { acceptedRevisionCount: 'desc' },
            { firstAcceptedAt: 'asc' },
            { contributorId: 'asc' },
          ],
          skip: offset,
          take: limit,
        }),
      }),
      { isolationLevel: 'RepeatableRead' },
    );
    const profiles = new Map(
      (await this.profiles.read(rows.map((row) => row.contributorId))).map(
        (profile) => [profile.id, profile],
      ),
    );
    return {
      total,
      offset,
      limit,
      items: rows.map((row) => ({
        ...row,
        profile: profiles.get(row.contributorId) ?? null,
      })),
    };
  }
  async history(
    viewerId: string | null,
    pageId: string,
    offset: number,
    limit: number,
  ) {
    const scope = await this.scope(viewerId);
    if (!scope.facts.authenticated) return [];
    const revisions = await this.prisma.researchRevision.findMany({
      where: {
        pageId,
        page: scope.where,
        state: { in: ['PUBLISHED', 'SUPERSEDED'] },
      },
      select: {
        id: true,
        number: true,
        authorId: true,
        createdAt: true,
        editSummary: true,
        reviewDecisions: {
          where: { action: { in: ['PUBLISHED', 'ROLLED_BACK'] } },
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 1,
          select: { action: true },
        },
        state: true,
      },
      orderBy: { number: 'desc' },
      skip: offset,
      take: limit,
    });
    return revisions.map(({ reviewDecisions, ...entry }) => ({
      ...entry,
      publicationDecision: reviewDecisions[0]?.action ?? null,
    }));
  }

  async compare(
    viewerId: string | null,
    pageId: string,
    from: string,
    to: string,
  ) {
    const scope = await this.scope(viewerId);
    const revisions = await this.prisma.researchRevision.findMany({
      where: {
        pageId,
        page: scope.facts.guardian
          ? {
              OR: [
                scope.where,
                {
                  state: 'DRAFT',
                  ...researchAudience(scope.facts.groups, true),
                },
              ],
            }
          : scope.where,
        id: { in: [from, to] },
        ...(scope.facts.guardian
          ? {}
          : { state: { in: ['PUBLISHED', 'SUPERSEDED'] } }),
      },
      select: { id: true, document: true },
    });
    const left = revisions.find((row) => row.id === from);
    const right = revisions.find((row) => row.id === to);
    if (!left || !right) return null;
    const [before, after] = await Promise.all(
      [left, right].map((row) =>
        this.editor.project(JSON.stringify(row.document), scope.viewerId),
      ),
    );
    return {
      fromDocumentJson: before.documentJson,
      toDocumentJson: after.documentJson,
    };
  }
}
