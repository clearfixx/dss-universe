/**
 * 📄 File: apps/api/src/composition/admin-elevation/admin-elevation-composition.module.ts
 *
 * Purpose: Root assembly for administrative elevation (LOC-04E). Connects the
 * core elevation services to the auth-owned password verifier and to the
 * Command Deck entry point. Core elevation code never imports feature modules.
 */

import { Global, Module } from '@nestjs/common';

import { AuditModule } from '@api/core/audit';
import { PrismaModule } from '@api/core/database';
import { RedisModule } from '@api/core/cache';
import { AuthorizationModule } from '@api/core/authorization';
import { AdminCommandDeckResolver } from '@api/core/authorization/admin-command-deck.resolver';
import { AuthModule } from '@api/modules/auth';
import {
  ADMIN_ELEVATION_CLOCK,
  ADMIN_ELEVATION_IDLE_TIMEOUT_MS,
  SYSTEM_ADMIN_ELEVATION_CLOCK,
} from '@api/core/admin-elevation/admin-elevation.clock';
import { AdminActivityInterceptor } from '@api/core/admin-elevation/admin-activity.interceptor';
import { AdminCsrfGuard } from '@api/core/admin-elevation/admin-csrf.guard';
import { AdminEligibilityGuard } from '@api/core/admin-elevation/admin-eligibility.guard';
import { AdminElevationAttemptLimiter } from '@api/core/admin-elevation/admin-elevation-attempt-limiter';
import { AdminElevationRevocationModule } from '@api/core/admin-elevation/admin-elevation-revocation.module';
import { AdminElevationGuard } from '@api/core/admin-elevation/admin-elevation.guard';
import { AdminElevationResolver } from '@api/core/admin-elevation/admin-elevation.resolver';
import { AdminElevationService } from '@api/core/admin-elevation/admin-elevation.service';
import { resolveIdleTimeoutMs } from '@api/core/admin-elevation/admin-elevation.policy';

/**
 * Global: administrative operations in every feature module reference the
 * elevation guards through RequireAdminOperation.
 */
@Global()
@Module({
  imports: [
    AuthModule,
    AuditModule,
    PrismaModule,
    RedisModule,
    AuthorizationModule,
    AdminElevationRevocationModule,
  ],
  providers: [
    AdminElevationService,
    AdminElevationAttemptLimiter,
    AdminElevationGuard,
    AdminEligibilityGuard,
    AdminActivityInterceptor,
    AdminCsrfGuard,
    AdminElevationResolver,
    AdminCommandDeckResolver,
    { provide: ADMIN_ELEVATION_CLOCK, useValue: SYSTEM_ADMIN_ELEVATION_CLOCK },
    {
      provide: ADMIN_ELEVATION_IDLE_TIMEOUT_MS,
      useFactory: () =>
        resolveIdleTimeoutMs(process.env.ADMIN_ELEVATION_IDLE_TIMEOUT_MINUTES),
    },
  ],
  exports: [
    AdminElevationService,
    AdminElevationGuard,
    AdminEligibilityGuard,
    AdminActivityInterceptor,
    AdminCsrfGuard,
  ],
})
export class AdminElevationCompositionModule {}
