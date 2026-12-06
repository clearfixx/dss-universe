/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Notifications
 * 📄 File: apps/api/src/modules/notifications/unified-inbox-source.module.ts
 *
 * 🎯 Purpose:
 * Exposes a narrow scan/read port over existing recipient inboxes.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { PrismaModule } from '@api/core/database';
import { UNIFIED_INBOX_SOURCE } from './contracts/unified-inbox-source.contract';
import { PrismaUnifiedInboxSource } from './infrastructure/prisma-unified-inbox-source';

@Module({
  imports: [PrismaModule],
  providers: [
    PrismaUnifiedInboxSource,
    { provide: UNIFIED_INBOX_SOURCE, useExisting: PrismaUnifiedInboxSource },
  ],
  exports: [UNIFIED_INBOX_SOURCE],
})
export class UnifiedInboxSourceModule {}
