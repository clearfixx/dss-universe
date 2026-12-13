/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Authentication
 * 📄 File: apps/api/src/modules/auth/auth.module.ts
 *
 * 🎯 Purpose:
 * Wires the Authentication module dependency graph.
 *
 * 🧠 Responsibilities:
 * • registers the AuthController;
 * • registers authentication application services;
 * • imports Core Auth and Authorization dependencies, never Users;
 * • binds the Core JWT strategy to the Auth-owned session validation capability.
 *
 * 🏗️ Architecture:
 * NestJS feature module.
 * Authentication handles credentials, sessions and opaque authentication flows.
 * Combined profile-bearing transport is wired in IdentityPresentationModule.
 * Authorization remains a separate concern.
 *
 * ⚠️ Important:
 * Authentication ≠ Authorization.
 * Do not move permissions logic into this module.
 *
 * 💡 Notes:
 * If Nest cannot resolve dependencies,
 * check module imports before blaming the cosmos. 🛰️
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { Module } from '@nestjs/common';
import { PasswordRecoveryService } from './application/services/password-recovery.service';
import { PrismaPasswordResetRepository } from './infrastructure/repositories/prisma-password-reset.repository';
import { PASSWORD_RESET_REPOSITORY } from './domain/repositories/password-reset.repository.interface';
import { LOGIN_ABUSE_REPOSITORY } from './domain/repositories/login-abuse.repository.interface';
import { PrismaLoginAbuseRepository } from './infrastructure/repositories/prisma-login-abuse.repository';
import { PasswordRecoveryResolver } from './presentation/graphql/resolvers/password-recovery.resolver';

import {
  ACCESS_SESSION_VALIDATOR,
  AuthCoreModule,
  JwtStrategy,
  CURRENT_PASSWORD_VERIFIER,
} from '@api/core/auth';
import { AuthorizationModule } from '@api/core/authorization';

import { AUTHENTICATION_FLOWS } from './contracts/authentication-flows.contract';
import { AUTH_SUBJECT_ELIGIBILITY } from './contracts/subject-eligibility.contract';
import { AUTH_ACCOUNT_EVIDENCE } from './contracts/account-evidence.contract';
import { AUTH_SUBJECT_EXISTENCE_READER } from './contracts/subject-existence-reader.contract';
import { PrismaSubjectExistenceReader } from './infrastructure/repositories/prisma-subject-existence.reader';
import { PrismaAccountEvidenceReader } from './infrastructure/repositories/prisma-account-evidence.reader';
import { PrismaSubjectEligibilityReader } from './infrastructure/repositories/prisma-subject-eligibility.reader';

import { AUTH_BAN_TICKETS } from './contracts/ban-tickets.contract';
import { PrismaBanTicketReader } from './infrastructure/repositories/prisma-ban-ticket.reader';

import { AuthService } from './application/services/auth.service';
import { PasswordHashService } from './application/services/password-hash.service';
import { AdminCredentialChangesService } from './application/services/admin-credential-changes.service';
import { ADMIN_CREDENTIAL_CHANGES } from './contracts/admin-credential-changes.contract';
import { TokenService } from './application/services/token.service';
import { AuthController } from './presentation/controllers/auth.controller';
import { AuthResolver } from './presentation/graphql/resolvers/auth.resolver';
import { AuthSessionService } from './application/services/auth-session.service';
import { AUTH_SESSION_REPOSITORY } from './domain/repositories/auth-session.repository.interface';
import { PrismaAuthSessionRepository } from './infrastructure/repositories/prisma-auth-session.repository';
import { EmailVerificationService } from './application/services/email-verification.service';
import { PrismaEmailVerificationRepository } from './infrastructure/repositories/prisma-email-verification.repository';
import { EMAIL_VERIFICATION_REPOSITORY } from './domain/repositories/email-verification.repository.interface';
import { EmailVerificationResolver } from './presentation/graphql/resolvers/email-verification.resolver';
import { LoginAbuseProtectionService } from './application/services/login-abuse-protection.service';
import { SecurityAlertService } from './application/services/security-alert.service';
import { SECURITY_ALERT_DELIVERY } from './domain/contracts/security-alert-delivery.interface';
import { BullmqSecurityAlertDelivery } from './infrastructure/delivery/bullmq-security-alert-delivery';
import { PASSWORD_RECOVERY_DELIVERY } from './domain/contracts/password-recovery-delivery.interface';
import { EMAIL_VERIFICATION_DELIVERY } from './domain/contracts/email-verification-delivery.interface';
import { BullmqPasswordRecoveryDelivery } from './infrastructure/delivery/bullmq-password-recovery-delivery';
import { BullmqEmailVerificationDelivery } from './infrastructure/delivery/bullmq-email-verification-delivery';
import { RECOVERY_RATE_LIMIT } from './domain/contracts/recovery-rate-limit.interface';
import { VERIFICATION_RATE_LIMIT } from './domain/contracts/verification-rate-limit.interface';
import { RedisRecoveryRateLimit } from './infrastructure/rate-limits/redis-recovery-rate-limit';
import { RedisVerificationRateLimit } from './infrastructure/rate-limits/redis-verification-rate-limit';
import { LOGIN_ABUSE_COUNTER } from './domain/contracts/login-abuse-counter.interface';
import { RedisLoginAbuseCounter } from './infrastructure/rate-limits/redis-login-abuse-counter';
import { TotpService } from './application/services/totp.service';
import { TwoFactorService } from './application/services/two-factor.service';
import { TWO_FACTOR_REPOSITORY } from './domain/repositories/two-factor.repository.interface';
import { PrismaTwoFactorRepository } from './infrastructure/repositories/prisma-two-factor.repository';
import { TwoFactorResolver } from './presentation/graphql/resolvers/two-factor.resolver';
import { AccessSessionValidationService } from './application/services/access-session-validation.service';
import { ACCESS_SESSION_REPOSITORY } from './domain/repositories/access-session.repository.interface';
import { PrismaAccessSessionRepository } from './infrastructure/repositories/prisma-access-session.repository';
import { ACCOUNT_CREDENTIALS_REPOSITORY } from './domain/repositories/account-credentials.repository.interface';
import { PrismaAccountCredentialsRepository } from './infrastructure/repositories/prisma-account-credentials.repository';

@Module({
  imports: [AuthCoreModule, AuthorizationModule],
  controllers: [AuthController],
  providers: [
    {
      provide: AUTH_SUBJECT_EXISTENCE_READER,
      useClass: PrismaSubjectExistenceReader,
    },
    { provide: AUTH_ACCOUNT_EVIDENCE, useClass: PrismaAccountEvidenceReader },
    { provide: AUTH_BAN_TICKETS, useClass: PrismaBanTicketReader },
    {
      provide: AUTH_SUBJECT_ELIGIBILITY,
      useClass: PrismaSubjectEligibilityReader,
    },
    JwtStrategy,
    {
      provide: ACCOUNT_CREDENTIALS_REPOSITORY,
      useClass: PrismaAccountCredentialsRepository,
    },
    AccessSessionValidationService,
    {
      provide: ACCESS_SESSION_VALIDATOR,
      useExisting: AccessSessionValidationService,
    },
    {
      provide: ACCESS_SESSION_REPOSITORY,
      useClass: PrismaAccessSessionRepository,
    },
    PasswordRecoveryService,
    { provide: RECOVERY_RATE_LIMIT, useClass: RedisRecoveryRateLimit },
    {
      provide: PASSWORD_RECOVERY_DELIVERY,
      useClass: BullmqPasswordRecoveryDelivery,
    },
    {
      provide: PASSWORD_RESET_REPOSITORY,
      useClass: PrismaPasswordResetRepository,
    },
    PasswordRecoveryResolver,
    EmailVerificationService,
    { provide: VERIFICATION_RATE_LIMIT, useClass: RedisVerificationRateLimit },
    {
      provide: EMAIL_VERIFICATION_DELIVERY,
      useClass: BullmqEmailVerificationDelivery,
    },
    {
      provide: EMAIL_VERIFICATION_REPOSITORY,
      useClass: PrismaEmailVerificationRepository,
    },
    EmailVerificationResolver,
    LoginAbuseProtectionService,
    { provide: LOGIN_ABUSE_COUNTER, useClass: RedisLoginAbuseCounter },
    { provide: CURRENT_PASSWORD_VERIFIER, useExisting: AuthService },
    { provide: LOGIN_ABUSE_REPOSITORY, useClass: PrismaLoginAbuseRepository },
    SecurityAlertService,
    { provide: SECURITY_ALERT_DELIVERY, useClass: BullmqSecurityAlertDelivery },
    TotpService,
    TwoFactorService,
    { provide: TWO_FACTOR_REPOSITORY, useClass: PrismaTwoFactorRepository },
    TwoFactorResolver,
    AuthService,
    { provide: AUTHENTICATION_FLOWS, useExisting: AuthService },
    PasswordHashService,
    AdminCredentialChangesService,
    {
      provide: ADMIN_CREDENTIAL_CHANGES,
      useExisting: AdminCredentialChangesService,
    },
    TokenService,
    AuthSessionService,
    AuthResolver,
    {
      provide: AUTH_SESSION_REPOSITORY,
      useClass: PrismaAuthSessionRepository,
    },
  ],
  exports: [
    AUTH_SUBJECT_EXISTENCE_READER,
    AUTHENTICATION_FLOWS,
    AUTH_SUBJECT_ELIGIBILITY,
    AUTH_ACCOUNT_EVIDENCE,
    AUTH_BAN_TICKETS,
    ADMIN_CREDENTIAL_CHANGES,
    CURRENT_PASSWORD_VERIFIER,
  ],
})
export class AuthModule {}
