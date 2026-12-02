// One-off: wires the real «Публікації» counter into Content Access.
import { readFileSync, writeFileSync } from "node:fs";

const root = new URL("../../../apps/api/src/", import.meta.url);
const header = (module, path, purpose) => `/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: ${module}
 * 📄 File: apps/api/src/${path}
 *
 * 🎯 Purpose:
 * ${purpose}
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
`;
const create = (path, module, purpose, body) =>
  writeFileSync(new URL(path, root), header(module, path, purpose) + body);
function edit(path, from, to) {
  const url = new URL(path, root);
  const raw = readFileSync(url, "utf8");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
  const next = text.replace(from, () => to);
  writeFileSync(
    url,
    raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next,
  );
}

// News owns what a public article is.
create(
  "modules/news/contracts/news-publication-count.contract.ts",
  "News",
  "Counts an author's articles that anyone can read now.",
  `export interface NewsPublicationCount {
  countPublicByAuthor(authorId: string): Promise<number>;
}

export const NEWS_PUBLICATION_COUNT = Symbol('NEWS_PUBLICATION_COUNT');
`,
);
create(
  "modules/news/infrastructure/prisma-news-publication-count.ts",
  "News",
  "Published, public articles of one author; drafts and members-only never count.",
  `import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { NewsPublicationCount } from '../contracts/news-publication-count.contract';

@Injectable()
export class PrismaNewsPublicationCount implements NewsPublicationCount {
  constructor(private readonly prisma: PrismaService) {}

  countPublicByAuthor(authorId: string): Promise<number> {
    return this.prisma.newsArticle.count({
      where: {
        authorId,
        status: 'PUBLISHED',
        visibility: 'PUBLIC',
        publishedAt: { lte: new Date() },
      },
    });
  }
}
`,
);
create(
  "modules/news/news-publication-count.module.ts",
  "News",
  "Publishes the count from a module that global composition can import without a cycle.",
  `import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { NEWS_PUBLICATION_COUNT } from './contracts/news-publication-count.contract';
import { PrismaNewsPublicationCount } from './infrastructure/prisma-news-publication-count';

@Module({
  imports: [PrismaModule],
  providers: [
    { provide: NEWS_PUBLICATION_COUNT, useClass: PrismaNewsPublicationCount },
  ],
  exports: [NEWS_PUBLICATION_COUNT],
})
export class NewsPublicationCountModule {}
`,
);
edit(
  "modules/news/index.ts",
  `export { NewsModule } from './news.module';`,
  `export { NewsModule } from './news.module';
export { NewsPublicationCountModule } from './news-publication-count.module';
export {
  NEWS_PUBLICATION_COUNT,
  type NewsPublicationCount,
} from './contracts/news-publication-count.contract';`,
);

// Research Lab owns what a public page is.
create(
  "modules/research-lab/contracts/research-publication-count.ts",
  "Research Lab",
  "Counts the pages a member created that anyone can read now.",
  `export interface ResearchPublicationCount {
  countPublicByCreator(creatorId: string): Promise<number>;
}

export const RESEARCH_PUBLICATION_COUNT = Symbol('RESEARCH_PUBLICATION_COUNT');
`,
);
create(
  "modules/research-lab/infrastructure/prisma-research-publication-count.ts",
  "Research Lab",
  "Active, public pages with a published revision, by creator; edits to others' pages never count.",
  `import { Injectable } from '@nestjs/common';
import { PrismaService } from '@api/core/database';
import type { ResearchPublicationCount } from '../contracts/research-publication-count';

@Injectable()
export class PrismaResearchPublicationCount implements ResearchPublicationCount {
  constructor(private readonly prisma: PrismaService) {}

  countPublicByCreator(creatorId: string): Promise<number> {
    return this.prisma.researchPage.count({
      where: {
        creatorId,
        state: 'ACTIVE',
        visibility: 'PUBLIC',
        publishedRevisionId: { not: null },
      },
    });
  }
}
`,
);
create(
  "modules/research-lab/research-publication-count.module.ts",
  "Research Lab",
  "Publishes the count from a module that global composition can import without a cycle.",
  `import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { RESEARCH_PUBLICATION_COUNT } from './contracts/research-publication-count';
import { PrismaResearchPublicationCount } from './infrastructure/prisma-research-publication-count';

@Module({
  imports: [PrismaModule],
  providers: [
    {
      provide: RESEARCH_PUBLICATION_COUNT,
      useClass: PrismaResearchPublicationCount,
    },
  ],
  exports: [RESEARCH_PUBLICATION_COUNT],
})
export class ResearchPublicationCountModule {}
`,
);
edit(
  "modules/research-lab/index.ts",
  `export { ResearchLabModule } from './research-lab.module';`,
  `export { ResearchLabModule } from './research-lab.module';
export { ResearchPublicationCountModule } from './research-publication-count.module';
export {
  RESEARCH_PUBLICATION_COUNT,
  type ResearchPublicationCount,
} from './contracts/research-publication-count';`,
);

// Content Access asks for one number.
create(
  "modules/content-access/domain/ports/gate-publication-count.interface.ts",
  "Content Access",
  "Supplies the PUBLICATIONS gate fact: a member's publications anyone can read.",
  `export interface GatePublicationCountReader {
  countByAuthor(subjectId: string): Promise<number>;
}

export const GATE_PUBLICATION_COUNT = Symbol('GATE_PUBLICATION_COUNT');
`,
);
edit(
  "modules/content-access/index.ts",
  `  GATE_FORUM_POST_COUNT,`,
  `  GATE_FORUM_POST_COUNT,`,
);
{
  const url = new URL("modules/content-access/index.ts", root);
  writeFileSync(
    url,
    `${readFileSync(url, "utf8").trimEnd()}
export {
  GATE_PUBLICATION_COUNT,
  type GatePublicationCountReader,
} from './domain/ports/gate-publication-count.interface';
`,
  );
}
const facts =
  "modules/content-access/application/services/content-gate-viewer-facts.service.ts";
edit(
  facts,
  `    private readonly forumPosts: GateForumPostCountReader,
  ) {}`,
  `    private readonly forumPosts: GateForumPostCountReader,
    @Inject(GATE_PUBLICATION_COUNT)
    private readonly publications: GatePublicationCountReader,
  ) {}`,
);
edit(
  facts,
  `    const [comments, reputation, readOnly, forumPosts] = await Promise.all([`,
  `    const [comments, reputation, readOnly, forumPosts, publications] =
      await Promise.all([`,
);
edit(
  facts,
  `      this.forumPosts.countByAuthor(subjectId),
    ]);`,
  `      this.forumPosts.countByAuthor(subjectId),
        this.publications.countByAuthor(subjectId),
      ]);`,
);
edit(
  facts,
  `      // Explicit placeholder until a publishing ledger docks here.
      publications: 0,`,
  `      publications,`,
);
edit(
  facts,
  `} from '../../domain/ports/gate-forum-post-count.interface';`,
  `} from '../../domain/ports/gate-forum-post-count.interface';
import {
  GATE_PUBLICATION_COUNT,
  type GatePublicationCountReader,
} from '../../domain/ports/gate-publication-count.interface';`,
);

create(
  "composition/content-reads/infrastructure/gate-publication-count.adapter.ts",
  "Content Read Integration",
  "Adds up public News articles and Research Lab pages for the PUBLICATIONS gate (owner 2026-12-01).",
  `import { Inject, Injectable } from '@nestjs/common';
import type { GatePublicationCountReader } from '@api/modules/content-access';
import {
  NEWS_PUBLICATION_COUNT,
  type NewsPublicationCount,
} from '@api/modules/news';
import {
  RESEARCH_PUBLICATION_COUNT,
  type ResearchPublicationCount,
} from '@api/modules/research-lab';

@Injectable()
export class GatePublicationCountAdapter implements GatePublicationCountReader {
  constructor(
    @Inject(NEWS_PUBLICATION_COUNT)
    private readonly news: NewsPublicationCount,
    @Inject(RESEARCH_PUBLICATION_COUNT)
    private readonly research: ResearchPublicationCount,
  ) {}

  async countByAuthor(subjectId: string): Promise<number> {
    const [articles, pages] = await Promise.all([
      this.news.countPublicByAuthor(subjectId),
      this.research.countPublicByCreator(subjectId),
    ]);
    return articles + pages;
  }
}
`,
);
const wiring = "composition/content-reads/content-read-integration.module.ts";
edit(
  wiring,
  `  GATE_FORUM_POST_COUNT,
} from '@api/modules/content-access';`,
  `  GATE_FORUM_POST_COUNT,
  GATE_PUBLICATION_COUNT,
} from '@api/modules/content-access';
import { NewsPublicationCountModule } from '@api/modules/news';
import { ResearchPublicationCountModule } from '@api/modules/research-lab';
import { GatePublicationCountAdapter } from './infrastructure/gate-publication-count.adapter';`,
);
edit(
  wiring,
  `    ResearchLabModule,
  ],`,
  `    ResearchLabModule,
    NewsPublicationCountModule,
    ResearchPublicationCountModule,
  ],`,
);
edit(
  wiring,
  `    { provide: FORUM_MEMBER_CARDS, useClass: ForumMemberCardsAdapter },`,
  `    { provide: GATE_PUBLICATION_COUNT, useClass: GatePublicationCountAdapter },
    { provide: FORUM_MEMBER_CARDS, useClass: ForumMemberCardsAdapter },`,
);
edit(
  wiring,
  `    GATE_FORUM_POST_COUNT,
  ],
})`,
  `    GATE_FORUM_POST_COUNT,
    GATE_PUBLICATION_COUNT,
  ],
})`,
);
console.log("publication count wired");
