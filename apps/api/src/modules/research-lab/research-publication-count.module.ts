/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Research Lab
 * 📄 File: apps/api/src/modules/research-lab/research-publication-count.module.ts
 *
 * 🎯 Purpose:
 * Publishes the count from a module that global composition can import without a cycle.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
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
