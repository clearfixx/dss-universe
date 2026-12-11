/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/catalog-version.ts
 *
 * 🎯 Purpose:
 * Increments the published catalog version inside the caller's transaction.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { TransactionClient } from '@api/core/database';

export async function bumpCatalogVersion(
  tx: TransactionClient,
): Promise<number> {
  const state = await tx.localizationCatalogState.update({
    where: { id: 1 },
    data: { version: { increment: 1 } },
  });
  return state.version;
}
