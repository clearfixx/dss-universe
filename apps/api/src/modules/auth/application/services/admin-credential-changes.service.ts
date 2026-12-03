/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Auth
 * 📄 File: apps/api/src/modules/auth/application/services/admin-credential-changes.service.ts
 *
 * 🎯 Purpose:
 * Implements the administrator credential changes contract on top of the
 * credentials repository and the password hasher.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Inject, Injectable } from '@nestjs/common';

import {
  ACCOUNT_CREDENTIALS_REPOSITORY,
  type AccountCredentialsRepository,
} from '../../domain/repositories/account-credentials.repository.interface';
import type { AdminCredentialChanges } from '../../contracts/admin-credential-changes.contract';
import { PasswordHashService } from './password-hash.service';

@Injectable()
export class AdminCredentialChangesService implements AdminCredentialChanges {
  constructor(
    @Inject(ACCOUNT_CREDENTIALS_REPOSITORY)
    private readonly credentials: AccountCredentialsRepository,
    private readonly hasher: PasswordHashService,
  ) {}

  async setPassword(subjectId: string, password: string): Promise<void> {
    const passwordHash = await this.hasher.hash(password);
    await this.credentials.changePasswordHash(subjectId, passwordHash);
  }

  changeEmail(subjectId: string, email: string): Promise<void> {
    return this.credentials.changeEmail(subjectId, email);
  }
}
