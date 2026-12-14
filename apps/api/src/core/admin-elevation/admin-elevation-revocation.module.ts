/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation-revocation.module.ts
 *
 * Purpose: Exposes the elevation revocation capability to auth-owned write paths
 * without importing the full elevation module (which depends on auth).
 */

import { Global, Module } from '@nestjs/common';

import { AuditModule } from '@api/core/audit';

import { AdminElevationRevocationService } from './admin-elevation-revocation.service';

/** Global: auth-owned write paths in several modules revoke elevations in-tx. */
@Global()
@Module({
  imports: [AuditModule],
  providers: [AdminElevationRevocationService],
  exports: [AdminElevationRevocationService],
})
export class AdminElevationRevocationModule {}
