/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Content Access
 * 📄 File: apps/api/src/modules/content-access/domain/ports/gate-publication-count.interface.ts
 *
 * 🎯 Purpose:
 * Supplies the PUBLICATIONS gate fact: a member's publications anyone can read.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
export interface GatePublicationCountReader {
  countByAuthor(subjectId: string): Promise<number>;
}

export const GATE_PUBLICATION_COUNT = Symbol('GATE_PUBLICATION_COUNT');
