/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Identity Composition
 * 📄 File: apps/api/src/composition/identity/application/authentication-presentation.service.ts
 *
 * 🎯 Purpose:
 * Coordinates registration and existing profile-bearing authentication responses.
 *
 * 🧠 Responsibilities:
 * • binds profile creation to atomic credential enrollment;
 * • invokes Auth flows through opaque contracts;
 * • assembles allowlisted Users presentation with explicit token responses.
 *
 * 🏗️ Architecture:
 * Named multi-owner composition use case, outside participating feature services.
 *
 * ⚠️ Important:
 * No hashing, session validation, permission decisions or ORM access belongs here.
 * Missing presentation cannot return a successful combined response.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  AUTHENTICATION_FLOWS,
  AUTH_ERRORS,
  type AuthenticationFlows,
  type AuthenticationResult,
  type AuthClient,
  type LoginCredentials,
} from '@api/modules/auth';
import {
  VIEWER_PROFILE_READER,
  type ViewerProfile,
  type ViewerProfileReader,
} from '@api/modules/users';
import {
  REGISTRATION_TRANSACTION,
  type RegistrationTransaction,
} from './contracts/registration-transaction.contract';

/**
 * A rejected credential from the auth flow. Matched by name: the class is
 * internal to the Auth module and is not part of its published contract.
 */
function isCredentialDenial(failure: unknown): boolean {
  return (
    failure instanceof Error && failure.name === 'InvalidCredentialsException'
  );
}

/** Error class and code only: no message, no stack, no argument values. */
function describeFailure(failure: unknown): string {
  if (!(failure instanceof Error)) return 'non-error value';
  const code = (failure as { code?: unknown }).code;
  return typeof code === 'string' ? `${failure.name} (${code})` : failure.name;
}

@Injectable()
export class AuthenticationPresentationService {
  private readonly logger = new Logger(AuthenticationPresentationService.name);

  constructor(
    @Inject(AUTHENTICATION_FLOWS) private readonly auth: AuthenticationFlows,
    @Inject(VIEWER_PROFILE_READER)
    private readonly profiles: ViewerProfileReader,
    @Inject(REGISTRATION_TRANSACTION)
    private readonly registration: RegistrationTransaction,
  ) {}
  async register(
    input: Readonly<{
      email: string;
      password: string;
      username: string;
      displayName?: string;
    }>,
    client: AuthClient = {},
  ) {
    const subjectId = await this.auth.enroll(
      input.email,
      input.password,
      this.registration.forProfile({
        username: input.username,
        displayName: input.displayName,
      }),
    );
    return this.compose(
      await this.auth.completeRegistration(subjectId, client),
    );
  }
  async login(input: LoginCredentials, client: AuthClient = {}) {
    return this.compose(await this.auth.login(input, client));
  }
  async refresh(input: Readonly<{ refreshToken: string }>) {
    // The profile is read before the session rotation is written, so a profile
    // failure never leaves a rotated token the client did not receive.
    const loaded: { viewer?: ViewerProfile } = {};
    try {
      const result = await this.auth.refresh(input, {
        beforeRotation: async (subjectId) => {
          loaded.viewer = await this.viewerFor(subjectId);
        },
      });
      if (!loaded.viewer) {
        throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS);
      }
      return this.toPayload(result, loaded.viewer);
    } catch (failure) {
      // Rejected credentials and a missing profile share one uniform denial.
      if (
        isCredentialDenial(failure) ||
        failure instanceof UnauthorizedException
      ) {
        throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS);
      }
      // Anything else is an infrastructure failure, not a rejected session:
      // the client gets a retryable answer. The log carries only the error
      // class and code: messages and stacks can echo query arguments.
      this.logger.error(
        `Refresh failed for an infrastructure reason: ${describeFailure(failure)}`,
      );
      throw new ServiceUnavailableException(
        AUTH_ERRORS.TEMPORARILY_UNAVAILABLE,
      );
    }
  }
  async reactivateAccount(input: LoginCredentials, client: AuthClient = {}) {
    return this.compose(await this.auth.reactivateAccount(input, client));
  }
  private async compose(result: AuthenticationResult) {
    return this.toPayload(result, await this.viewerFor(result.subjectId));
  }

  /** Fails closed: a subject without a matching profile gets the uniform denial. */
  private async viewerFor(subjectId: string): Promise<ViewerProfile> {
    const user = await this.profiles.findById(subjectId);
    if (!user || user.id !== subjectId)
      throw new UnauthorizedException(AUTH_ERRORS.INVALID_CREDENTIALS);
    return user;
  }

  private toPayload(result: AuthenticationResult, user: ViewerProfile) {
    return {
      user: {
        id: user.id,
        email: user.email,
        username: user.username,
        displayName: user.displayName,
        bio: user.bio,
        location: user.location,
        website: user.website,
        technologies: [...user.technologies],
        interests: [...user.interests],
        avatarUrl: user.avatarUrl,
        coverUrl: user.coverUrl,
        status: user.status,
        emailVerifiedAt: user.emailVerifiedAt,
        lastSeenAt: user.lastSeenAt,
        createdAt: user.createdAt,
        updatedAt: user.updatedAt,
      },
      tokens: {
        accessToken: result.tokens.accessToken,
        refreshToken: result.tokens.refreshToken,
      },
    };
  }
}
