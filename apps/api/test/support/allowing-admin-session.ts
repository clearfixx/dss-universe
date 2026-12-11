/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Localization tests
 * 📄 File: apps/api/test/support/allowing-admin-session.ts
 *
 * 🎯 Purpose:
 * Test-only administrative session boundary. It checks permissions and nothing
 * else. Used with `overrideProvider` in e2e tests so business rules can be
 * exercised without a production bypass.
 *
 * ⚠️ Important:
 * Must never be imported from `src/`. Production wiring uses
 * UnavailableAdminSessionBoundary.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  assertPermission,
  type AdminSessionBoundary,
  type LocalizationActor,
} from '../../src/modules/localization/domain/localization.rules';

export class AllowingTestAdminSession implements AdminSessionBoundary {
  require(actor: LocalizationActor, permission: string): Promise<void> {
    return new Promise<void>((resolve) => {
      assertPermission(actor, permission);
      resolve();
    });
  }
}
