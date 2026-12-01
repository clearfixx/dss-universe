/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Research Lab
 * 📄 File: apps/api/src/modules/research-lab/contracts/research-publication-count.ts
 *
 * 🎯 Purpose:
 * Counts the pages a member created that anyone can read now.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export interface ResearchPublicationCount {
  countPublicByCreator(creatorId: string): Promise<number>;
}

export const RESEARCH_PUBLICATION_COUNT = Symbol('RESEARCH_PUBLICATION_COUNT');
