/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-access.policy.ts
 *
 * Purpose: The single server-side policy for administrative eligibility
 * (LOC-04E remediation, finding 4). Used by every administrative resolver and
 * by the elevation service, instead of role checks repeated per resolver.
 *
 * Eligibility = the user holds AdminCommandDeckAccess AND an administrative
 * role (admin or owner). A permission granted directly to a regular user is not
 * enough. Eligibility is a precondition for elevation; elevation grants no
 * permissions of its own. Localization permissions remain owner-only by default.
 */

import { Permission } from '@api/core/authorization/enums/permission.registry';

export const ADMIN_ELIGIBLE_ROLES = ['admin', 'owner'] as const;

export function isAdministrativeEligible(
  roles: readonly string[],
  permissions: readonly string[],
): boolean {
  const normalizedRoles = roles.map((role) => role.toLowerCase());
  const hasRole = ADMIN_ELIGIBLE_ROLES.some((role) =>
    normalizedRoles.includes(role),
  );
  return hasRole && permissions.includes(Permission.AdminCommandDeckAccess);
}
