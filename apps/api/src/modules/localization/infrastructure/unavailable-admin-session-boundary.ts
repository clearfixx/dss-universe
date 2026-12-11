/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization
 * 📄 File: apps/api/src/modules/localization/infrastructure/unavailable-admin-session-boundary.ts
 *
 * 🎯 Purpose:
 * Production default for the administrative session boundary: every
 * administrative localization operation is denied.
 *
 * ⚠️ Important:
 * This is intentionally not configurable. Enabling administration requires
 * the Command Deck administrative session module, not a flag.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Injectable } from '@nestjs/common';
import {
  ADMIN_BOUNDARY_NOT_READY_MESSAGE,
  type AdminSessionBoundary,
  LocalizationError,
} from '../domain/localization.rules';

@Injectable()
export class UnavailableAdminSessionBoundary implements AdminSessionBoundary {
  require(): Promise<void> {
    return Promise.reject(
      new LocalizationError('ACCESS_DENIED', ADMIN_BOUNDARY_NOT_READY_MESSAGE),
    );
  }
}
