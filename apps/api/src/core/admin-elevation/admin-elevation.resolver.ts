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
  ID,
  Int,
  InputType,
  Mutation,
  ObjectType,
  Query,
  Resolver,
  registerEnumType,
  Context,
} from '@nestjs/graphql';
import {
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import type { Request } from 'express';

import { AuthUser, JwtAuthGuard, type AuthenticatedUser } from '@api/core/auth';

import { AdminCsrfGuard } from './admin-csrf.guard';
import { AdminOwnerGuard } from './admin-owner.guard';
import { RequireAdminOperation } from './admin-operation.decorator';
import { issueAdminCsrfToken } from './admin-csrf';
import { AdminEligibilityGuard } from './admin-eligibility.guard';
import { toAdminElevationGraphQLError } from './admin-elevation.errors';
import {
  AdminElevationService,
  type AdminElevationAuditRecord,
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

@ObjectType('AdminElevationAuditRecord')
export class AdminElevationAuditRecordModel {
  @Field(() => ID)
  id!: string;

  @Field(() => String)
  action!: string;

  @Field(() => String, { nullable: true })
  actorId!: string | null;

  @Field(() => String, { nullable: true })
  targetId!: string | null;

  @Field(() => String, { nullable: true })
  reason!: string | null;

  /** JSON text. Raw IP and User-Agent are removed before it is returned. */
  @Field(() => String, { nullable: true })
  metadata!: string | null;

  @Field(() => Date)
  occurredAt!: Date;
}

@ObjectType('AdminElevationAuditPage')
export class AdminElevationAuditPageModel {
  @Field(() => [AdminElevationAuditRecordModel])
  items!: AdminElevationAuditRecordModel[];

  @Field(() => Int)
  total!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  limit!: number;

  @Field(() => Int)
  totalPages!: number;
}

@InputType('AdminElevationAuditPagination')
export class AdminElevationAuditPagination {
  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  page?: number;

  @Field(() => Int, { nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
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

  /**
   * Owner-only read of administrative audit records (AS-08). The Owner role is
   * required; permissions do not open it. Requires an elevated session like
   * every administrative operation.
   */
  @RequireAdminOperation()
  @Query(() => AdminElevationAuditPageModel)
  @UseGuards(JwtAuthGuard, AdminOwnerGuard)
  async adminElevationAuditLog(
    @Args('pagination', { nullable: true })
    pagination?: AdminElevationAuditPagination,
  ): Promise<AdminElevationAuditPageModel> {
    const page = await this.elevation.auditPage(
      pagination?.page ?? 1,
      pagination?.limit ?? 20,
    );
    const model = new AdminElevationAuditPageModel();
    model.items = page.items.map((item: AdminElevationAuditRecord) =>
      Object.assign(new AdminElevationAuditRecordModel(), {
        ...item,
        occurredAt: new Date(item.occurredAt),
      }),
    );
    model.total = page.total;
    model.page = page.page;
    model.limit = page.limit;
    model.totalPages = page.totalPages;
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
