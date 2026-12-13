/**
 * 📄 File: apps/api/src/core/admin-elevation/admin-elevation.resolver.ts
 *
 * Purpose: GraphQL contract for administrative elevation (LOC-04E §7).
 * • adminElevationStatus: read-only, never extends the elevation;
 * • elevateAdminSession: password confirmation, permission-gated, CSRF-checked;
 * • lockAdminSession: manual lock, CSRF-checked, no password required.
 */

import { UseGuards } from '@nestjs/common';
import {
  Args,
  Field,
  InputType,
  Mutation,
  ObjectType,
  Query,
  Resolver,
  registerEnumType,
  Context,
} from '@nestjs/graphql';
import { IsString, MaxLength, MinLength } from 'class-validator';
import type { Request } from 'express';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { AdminCsrfGuard } from './admin-csrf.guard';
import { issueAdminCsrfToken } from './admin-csrf';
import { AdminEligibilityGuard } from './admin-eligibility.guard';
import { toAdminElevationGraphQLError } from './admin-elevation.errors';
import {
  AdminElevationService,
  type AdminElevationSnapshot,
} from './admin-elevation.service';

@ObjectType('AdminCsrfToken')
export class AdminCsrfTokenModel {
  @Field(() => String)
  token!: string;

  @Field(() => Date)
  expiresAt!: Date;
}

export enum AdminElevationLockReasonGql {
  MANUAL = 'MANUAL',
  IDLE = 'IDLE',
  ABSOLUTE = 'ABSOLUTE',
  SESSION_REVOKED = 'SESSION_REVOKED',
  AUTHORITY_CHANGED = 'AUTHORITY_CHANGED',
}

registerEnumType(AdminElevationLockReasonGql, {
  name: 'AdminElevationLockReason',
});

@ObjectType('AdminElevationStatus')
export class AdminElevationStatusModel {
  @Field(() => Boolean)
  elevated!: boolean;

  @Field(() => AdminElevationLockReasonGql, { nullable: true })
  lockReason!: AdminElevationLockReasonGql | null;

  @Field(() => Date, { nullable: true })
  idleExpiresAt!: Date | null;

  @Field(() => Date, { nullable: true })
  absoluteExpiresAt!: Date | null;
}

@InputType('ElevateAdminSessionInput')
export class ElevateAdminSessionInput {
  @Field(() => String)
  @IsString()
  @MinLength(1)
  @MaxLength(256)
  currentPassword!: string;
}

function toModel(snapshot: AdminElevationSnapshot): AdminElevationStatusModel {
  const model = new AdminElevationStatusModel();
  model.elevated = snapshot.elevated;
  model.lockReason = snapshot.lockReason as AdminElevationLockReasonGql | null;
  model.idleExpiresAt = snapshot.idleExpiresAt;
  model.absoluteExpiresAt = snapshot.absoluteExpiresAt;
  return model;
}

function clientOf(request: Request | undefined): {
  ipAddress?: string;
  userAgent?: string;
} {
  const userAgent = request?.headers?.['user-agent'];
  return {
    ipAddress: request?.ip,
    userAgent: typeof userAgent === 'string' ? userAgent : undefined,
  };
}

@Resolver()
export class AdminElevationResolver {
  constructor(private readonly elevation: AdminElevationService) {}

  /**
   * Session-bound CSRF token for administrative mutations (AS-05). Issued only
   * to an eligible user; the token is bound to the trusted Session.id.
   */
  @Query(() => AdminCsrfTokenModel)
  @UseGuards(JwtAuthGuard, AdminEligibilityGuard)
  adminCsrfToken(@AuthUser() user: AuthenticatedUser): AdminCsrfTokenModel {
    const issued = issueAdminCsrfToken(user.sessionId, new Date());
    const model = new AdminCsrfTokenModel();
    model.token = issued.token;
    model.expiresAt = issued.expiresAt;
    return model;
  }

  @Query(() => AdminElevationStatusModel)
  @UseGuards(JwtAuthGuard, AdminEligibilityGuard)
  async adminElevationStatus(
    @AuthUser() user: AuthenticatedUser,
  ): Promise<AdminElevationStatusModel> {
    try {
      return toModel(
        await this.elevation.status({
          userId: user.id,
          sessionId: user.sessionId,
        }),
      );
    } catch (failure) {
      throw toAdminElevationGraphQLError(failure);
    }
  }

  @Mutation(() => AdminElevationStatusModel)
  @UseGuards(JwtAuthGuard, AdminEligibilityGuard, AdminCsrfGuard)
  async elevateAdminSession(
    @AuthUser() user: AuthenticatedUser,
    @Args('input') input: ElevateAdminSessionInput,
    @Context('req') request?: Request,
  ): Promise<AdminElevationStatusModel> {
    try {
      return toModel(
        await this.elevation.elevate(
          { userId: user.id, sessionId: user.sessionId },
          input.currentPassword,
          clientOf(request),
        ),
      );
    } catch (failure) {
      throw toAdminElevationGraphQLError(failure);
    }
  }

  @Mutation(() => AdminElevationStatusModel)
  @UseGuards(JwtAuthGuard, AdminEligibilityGuard, AdminCsrfGuard)
  async lockAdminSession(
    @AuthUser() user: AuthenticatedUser,
    @Context('req') request?: Request,
  ): Promise<AdminElevationStatusModel> {
    try {
      return toModel(
        await this.elevation.lock(
          { userId: user.id, sessionId: user.sessionId },
          clientOf(request),
        ),
      );
    } catch (failure) {
      throw toAdminElevationGraphQLError(failure);
    }
  }
}
