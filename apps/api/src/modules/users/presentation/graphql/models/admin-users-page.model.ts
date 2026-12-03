/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Users
 * 📄 File: apps/api/src/modules/users/presentation/graphql/models/admin-users-page.model.ts
 *
 * 🎯 Purpose:
 * GraphQL shapes of the Command Deck users list (admin-only).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Field, ID, Int, ObjectType } from '@nestjs/graphql';

@ObjectType('AdminUserLastSession')
export class AdminUserLastSessionModel {
  @Field(() => String, { nullable: true })
  ipAddress!: string | null;

  @Field(() => String, { nullable: true })
  userAgent!: string | null;
}

@ObjectType('AdminUserRow')
export class AdminUserRowModel {
  @Field(() => ID)
  id!: string;

  @Field()
  username!: string;

  @Field(() => String, { nullable: true })
  displayName!: string | null;

  @Field(() => String, { nullable: true })
  avatarUrl!: string | null;

  @Field()
  createdAt!: string;

  @Field(() => String, { nullable: true })
  lastSeenAt!: string | null;

  @Field()
  isOnline!: boolean;

  @Field()
  status!: string;

  @Field(() => [String])
  roles!: string[];

  @Field(() => AdminUserLastSessionModel, { nullable: true })
  lastSession!: AdminUserLastSessionModel | null;
}

@ObjectType('AdminUserActiveSession')
export class AdminUserActiveSessionModel {
  @Field(() => ID)
  id!: string;

  @Field(() => String, { nullable: true })
  ipAddress!: string | null;

  @Field(() => String, { nullable: true })
  userAgent!: string | null;

  @Field()
  createdAt!: string;

  @Field()
  expiresAt!: string;
}

@ObjectType('AdminUserDetail')
export class AdminUserDetailModel extends AdminUserRowModel {
  @Field()
  email!: string;

  @Field(() => String, { nullable: true })
  emailVerifiedAt!: string | null;

  @Field(() => String, { nullable: true })
  bio!: string | null;

  @Field(() => String, { nullable: true })
  location!: string | null;

  @Field(() => String, { nullable: true })
  website!: string | null;

  @Field(() => String, { nullable: true })
  coverUrl!: string | null;

  @Field(() => [String])
  technologies!: string[];

  @Field(() => [String])
  interests!: string[];

  @Field()
  updatedAt!: string;

  @Field(() => Int)
  loginFailedAttempts!: number;

  @Field(() => String, { nullable: true })
  loginLockedUntil!: string | null;

  @Field(() => String, { nullable: true })
  deactivatedAt!: string | null;

  @Field(() => Int)
  authVersion!: number;

  @Field()
  twoFactorEnabled!: boolean;

  @Field(() => Int)
  followerCount!: number;

  @Field(() => Int)
  followingCount!: number;

  @Field(() => [AdminUserActiveSessionModel])
  activeSessions!: AdminUserActiveSessionModel[];
}

@ObjectType('AdminUsersPage')
export class AdminUsersPageModel {
  @Field(() => [AdminUserRowModel])
  items!: AdminUserRowModel[];

  @Field(() => Int)
  total!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  limit!: number;

  @Field(() => Int)
  totalPages!: number;
}

@ObjectType('AdminAuditRecord')
export class AdminAuditRecordModel {
  @Field(() => ID)
  id!: string;

  @Field()
  action!: string;

  @Field(() => String, { nullable: true })
  actorId!: string | null;

  @Field(() => String, { nullable: true })
  reason!: string | null;

  /** JSON text, e.g. the changed fields with from / to values. */
  @Field(() => String, { nullable: true })
  metadata!: string | null;

  @Field()
  occurredAt!: string;
}

@ObjectType('AdminAuditPage')
export class AdminAuditPageModel {
  @Field(() => [AdminAuditRecordModel])
  items!: AdminAuditRecordModel[];

  @Field(() => Int)
  total!: number;

  @Field(() => Int)
  page!: number;

  @Field(() => Int)
  limit!: number;

  @Field(() => Int)
  totalPages!: number;
}
