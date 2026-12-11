/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 🌱 Module: Database Seed
 * 📄 File: apps/api/prisma/seed/localization-keys.seed.ts
 *
 * 🎯 Purpose:
 * Bootstraps and upgrades the system localization keys from the bundled
 * Ukrainian catalog. Runs with the normal seed on a fresh install and on every
 * release that runs `db:seed`.
 *
 * ⚠️ Important:
 * Trusted server operation. It does not depend on the administrative API or on
 * an administrative session. It is idempotent.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import type { PrismaClient } from '@prisma/client';
import { SYSTEM_MESSAGES_UK } from '@dss/localization';
import {
  AuditRedactionService,
  AuditWriterService,
} from '../../src/core/audit';
import { syncSystemKeys } from '../../src/modules/localization/infrastructure/system-key-sync';

export async function seedLocalizationKeys(
  prisma: PrismaClient,
): Promise<void> {
  console.log('Synchronizing localization system keys...');
  const audit = new AuditWriterService(new AuditRedactionService());
  const result = await prisma.$transaction((tx) =>
    syncSystemKeys(tx, audit, SYSTEM_MESSAGES_UK),
  );
  console.log(
    `Localization keys: created ${result.created}, updated ${result.updated}, retired ${result.retired}, restored ${result.restored}`,
  );
}
