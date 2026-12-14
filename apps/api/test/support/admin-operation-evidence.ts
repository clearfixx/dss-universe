/**
 * 📄 File: apps/api/test/support/admin-operation-evidence.ts
 *
 * Explicit evidence for the administrative operation matrix. Each entry names
 * an operation identity (as the generator prints it) and an exact test title.
 *
 * level:
 *   'transport' — the named test sends the request through HTTP/GraphQL and
 *                 asserts the authorization outcome (code/status);
 *   'service'   — the named test exercises the service directly. It proves the
 *                 domain rule, not the transport guard.
 *
 * Nothing is marked verified by a text match of the operation name. The
 * generator (tools/agent-helpers/loc-04e/build-admin-operation-matrix.cjs)
 * reports `verified` only when the named title exists in the named file.
 */

export interface AdminOperationEvidence {
  readonly identity: string;
  readonly level: 'transport' | 'service';
  readonly file: string;
  readonly test: string;
}

export const ADMIN_OPERATION_EVIDENCE: readonly AdminOperationEvidence[] = [
  {
    identity: 'REST POST /api/iam/permissions',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses a guest with 401',
  },
  {
    identity: 'REST POST /api/iam/permissions',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses a forged CSRF token with FORBIDDEN',
  },
  {
    identity: 'REST POST /api/iam/permissions',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'allows the authorised administrator: permission, eligibility, elevation and CSRF',
  },
  {
    identity: 'GQL Mutation updateCommunityPointRule',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses a guest with UNAUTHENTICATED',
  },
  {
    identity: 'GQL Mutation updateCommunityPointRule',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses a forged CSRF token with FORBIDDEN',
  },
  {
    identity: 'GQL Mutation updateCommunityPointRule',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'allows the authorised administrator: permission, eligibility, elevation and CSRF',
  },
  {
    identity: 'GQL Mutation updateForumRankingSettings',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses ranking settings without elevation with ADMIN_ELEVATION_REQUIRED',
  },
  {
    identity: 'GQL Mutation updateForumRankingSettings',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses ranking settings for an elevated administrator without forum.structure.manage',
  },
  {
    identity: 'GQL Mutation updateForumRankingSettings',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'saves ranking settings for an elevated administrator with forum.structure.manage',
  },
  {
    identity: 'GQL Query adminElevationAuditLog',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'lets only an elevated Owner read the audit, without IP or User-Agent',
  },
  {
    identity: 'GQL Query adminElevationAuditLog',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'refuses an elevated administrator who is not the Owner',
  },
  {
    identity: 'GQL Query adminElevationAuditLog',
    level: 'transport',
    file: 'test/admin-operations-authorization.e2e-spec.ts',
    test: 'requires elevation even for the Owner',
  },
  {
    identity: 'GQL Mutation elevateAdminSession',
    level: 'service',
    file: 'test/admin-elevation.e2e-spec.ts',
    test: 'rejects a wrong password with INVALID_PASSWORD and audits the denial',
  },
  {
    identity: 'GQL Mutation elevateAdminSession',
    level: 'service',
    file: 'test/admin-elevation.e2e-spec.ts',
    test: 'limits attempts per user across several main sessions (AS-04)',
  },
  {
    identity: 'GQL Mutation lockAdminSession',
    level: 'service',
    file: 'test/admin-elevation.e2e-spec.ts',
    test: 'manual lock removes the elevation without revoking the main session',
  },
  {
    identity: 'GQL Query adminElevationStatus',
    level: 'service',
    file: 'test/admin-elevation.e2e-spec.ts',
    test: 'does not extend the elevation from status queries (AS-03)',
  },
];
