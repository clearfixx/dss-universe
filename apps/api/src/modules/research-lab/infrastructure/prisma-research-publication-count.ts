/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Research Lab
 * 📄 File: apps/api/src/modules/research-lab/infrastructure/prisma-research-publication-count.ts
 *
 * 🎯 Purpose:
 * Active, public pages with a published revision, by creator; edits to others' pages never count.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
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
