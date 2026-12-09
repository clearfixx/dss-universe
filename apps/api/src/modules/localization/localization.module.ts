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
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';
import { AuthorizationModule } from '@api/core/authorization';
import { LocalizationCatalogService } from './infrastructure/localization-catalog.service';
import { LocalizationRegistryService } from './infrastructure/localization-registry.service';
import { LocalizationResolver } from './presentation/localization.resolver';

@Module({
  imports: [AuthorizationModule],
  providers: [
    LocalizationRegistryService,
    LocalizationCatalogService,
    LocalizationResolver,
  ],
  exports: [LocalizationCatalogService],
})
export class LocalizationModule {}
