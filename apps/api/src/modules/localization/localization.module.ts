/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/localization.module.ts
 *
 * 🎯 Purpose:
 * Assembles the localization registry.
 *
 * ⚠️ Important:
 * The administrative session boundary is bound to UnavailableAdminSessionBoundary,
 * which denies every administrative operation until the Command Deck session
 * module exists. Tests override this provider; production never does.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@api/core/authorization';
import { ADMIN_SESSION_BOUNDARY } from './domain/localization.rules';
import { LocalizationCatalogService } from './infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from './infrastructure/localization-registry.service';
import { AdminSessionBoundaryImpl } from './infrastructure/admin-session-boundary.impl';
import { LocalizationResolver } from './presentation/localization.resolver';

@Module({
  imports: [AuthorizationModule],
  providers: [
    LocalizationRegistryService,
    LocalizationCatalogService,
    AdminSessionBoundaryImpl,
    {
      provide: ADMIN_SESSION_BOUNDARY,
      useExisting: AdminSessionBoundaryImpl,
    },
    LocalizationResolver,
  ],
  exports: [LocalizationCatalogService],
})
export class LocalizationModule {}
