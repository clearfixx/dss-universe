/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Auth
 * 📄 File: apps/api/src/modules/auth/contracts/admin-credential-changes.contract.ts
 *
 * 🎯 Purpose:
 * Administrator credential changes on another account: set a new password
 * (hashed here) and change the login email. Both revoke the account's
 * sessions, as the auth module always does for credential changes.
 *
 * ⚠️ Important:
 * Callers check the account state and permissions. The password is never
 * returned. This is a write-only contract.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export interface AdminCredentialChanges {
  setPassword(subjectId: string, password: string): Promise<void>;
  changeEmail(subjectId: string, email: string): Promise<void>;
}

export const ADMIN_CREDENTIAL_CHANGES = Symbol('ADMIN_CREDENTIAL_CHANGES');
