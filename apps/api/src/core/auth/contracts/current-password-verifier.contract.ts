/**
 * Re-confirms a subject's current password for sensitive actions such as
 * administrative elevation. Implementations must not reveal whether the
 * account exists: a mismatch and an inactive account both return false.
 * Infrastructure failures throw and must not be mapped to a wrong password.
 */
export interface CurrentPasswordVerifier {
  verifyCurrentPassword(subjectId: string, password: string): Promise<boolean>;
}

export const CURRENT_PASSWORD_VERIFIER = Symbol('CURRENT_PASSWORD_VERIFIER');
