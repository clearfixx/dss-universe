/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/admin-session-boundary.impl.ts
 *
 * 🎯 Purpose:
 * Administrative session boundary for localization (LOC-04E §E4). Each
 * administrative operation requires:
 *   1. a valid main session (trusted sessionId from the server auth context);
 *   2. a live administrative elevation of that exact session (fenced by the
 *      elevation id, enforced by AdminElevationService.assertElevated);
 *   3. the localization permission (existing assertPermission policy).
 * Elevation grants no permission; the permission check always applies.
 *
 * ⚠️ Important:
 * NOT bound in production. LocalizationModule keeps UnavailableAdminSessionBoundary.
 * Tests bind this implementation through test DI only.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';

import { AdminElevationError } from '@api/core/admin-elevation/admin-elevation.errors';
import { AdminElevationService } from '@api/core/admin-elevation/admin-elevation.service';

import {
  assertPermission,
  type AdminSessionBoundary,
  type LocalizationActor,
  LocalizationError,
} from '../domain/localization.rules';

const ELEVATION_REQUIRED_MESSAGE =
  'Localization administration requires an elevated administrative session.';

@Injectable()
export class AdminSessionBoundaryImpl implements AdminSessionBoundary {
  constructor(private readonly elevation: AdminElevationService) {}

  async require(actor: LocalizationActor, permission: string): Promise<void> {
    if (!actor.sessionId) {
      throw new LocalizationError('ACCESS_DENIED', ELEVATION_REQUIRED_MESSAGE);
    }
    try {
      await this.elevation.assertElevated({
        userId: actor.id,
        sessionId: actor.sessionId,
      });
    } catch (failure) {
      if (failure instanceof AdminElevationError) {
        throw new LocalizationError(
          'ACCESS_DENIED',
          ELEVATION_REQUIRED_MESSAGE,
        );
      }
      throw failure;
    }
    assertPermission(actor, permission);
  }
}
