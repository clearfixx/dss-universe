/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Composition · Admin user accounts
 * 📄 File: apps/api/src/composition/admin-user-accounts/admin-user-accounts.module.ts
 *
 * 🎯 Purpose:
 * Wires the administrator account actions (password, email, gamification)
 * across the auth, levels and community-points modules.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { Module } from '@nestjs/common';

import { PrismaModule } from '@api/core/database';
import { AuthModule } from '@api/modules/auth';
import { CommunityPointsModule } from '@api/modules/community-points';
import { LevelsModule } from '@api/modules/levels';

import { AdminUserAccountsService } from './admin-user-accounts.service';
import { AdminUserAccountsResolver } from './admin-user-accounts.graphql';

@Module({
  imports: [PrismaModule, AuthModule, LevelsModule, CommunityPointsModule],
  providers: [AdminUserAccountsService, AdminUserAccountsResolver],
})
export class AdminUserAccountsModule {}
