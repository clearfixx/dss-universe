/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 🌱 Module: Database Seed
 * 📄 File: role-permissions.seed.ts
 *
 * 🎯 Purpose:
 * Assigns base permissions to system roles.
 *
 * 🧠 Responsibilities:
 * • maps system roles to permission keys;
 * • creates missing role-permission assignments;
 * • keeps seeded RBAC defaults predictable.
 *
 * 🏗️ Architecture:
 * Database seed.
 *
 * Role
 *   ↓
 * RolePermission
 *   ↓
 * Permission
 *
 * ⚠️ Important:
 * Backend checks permissions, not role names.
 *
 * 💡 Notes:
 * If you want `if (role === "admin")`,
 * drink coffee and add a permission instead. ☕
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

import { PrismaClient } from '@prisma/client';

import {
  Permission,
  PERMISSION_LIST,
  type PermissionKey,
} from '../../src/core/authorization';

const ROLE_PERMISSIONS: Record<string, PermissionKey[]> = {
  // Authors hide parts of posts where a section allows it.
  user: [Permission.UsersRead, Permission.ContentGatesConfigure],
  contributor: [Permission.UsersRead, Permission.ContentGatesConfigure],

  moderator: [
    Permission.ContentGatesConfigure,
    Permission.UsersRead,
    Permission.UsersUpdate,
    Permission.UsersBan,

    Permission.RolesRead,

    Permission.PermissionsRead,
    Permission.ReputationReverse,
    Permission.CommunityPointsReverse,
    Permission.ContentReportsReview,
    Permission.PrivateMessageReportsView,
    Permission.ModerationAnnotationsManage,
    Permission.ModerationSanctionsView,
    Permission.ModerationWarningsIssue,
    Permission.ModerationReadOnlyIssue,
    Permission.ModerationSanctionsRevoke,
    Permission.ForumNetworkView,
    Permission.NewsReview,
    Permission.NewsLinksManage,
    Permission.NewsPinsManage,
    Permission.MissionsManage,
    Permission.EventsManage,
  ],

  admin: [
    Permission.ContentGatesConfigure,
    Permission.UsersRead,
    Permission.UsersCreate,
    Permission.UsersUpdate,
    Permission.UsersDelete,
    Permission.UsersBan,
    Permission.UsersAccountsManage,

    Permission.RolesRead,
    Permission.RolesCreate,
    Permission.RolesUpdate,
    Permission.RolesDelete,

    Permission.PermissionsRead,
    Permission.PermissionsManage,

    Permission.AdminCommandDeckAccess,
    Permission.SystemSettingsRead,
    Permission.SystemSettingsUpdate,
    Permission.MediaQuarantineManage,
    Permission.MediaLibraryRead,
    Permission.MediaJobsManage,
    Permission.ReputationReverse,
    Permission.ReputationSettingsManage,
    Permission.CommunityPointsReverse,
    Permission.CommunityPointsSettingsManage,
    Permission.LevelsSettingsManage,
    Permission.CustomTitlesManage,
    Permission.CustomTitlesSettingsManage,
    Permission.MissionsManage,
    Permission.EventsManage,
    Permission.AchievementsManage,
    Permission.ContentReportsReview,
    Permission.PrivateMessageReportsView,
    Permission.PrivateMessagesPurge,
    Permission.ModerationAnnotationsManage,
    Permission.ModerationSanctionsView,
    Permission.ModerationWarningsIssue,
    Permission.ModerationReadOnlyIssue,
    Permission.ModerationSanctionsRevoke,
    Permission.ModerationSanctionsStaff,
    Permission.ModerationPolicyManage,
    Permission.ModerationRulesManage,
    Permission.ModerationBansManage,
    Permission.CmsPagesManage,
    Permission.ForumStructureManage,
    Permission.ForumModeratorsAssign,
    Permission.ForumModerateAll,
    Permission.ForumNetworkView,
    Permission.ForumNetworkDelete,

    Permission.ResearchLabOrganize,

    Permission.NewsReview,
    Permission.NewsPublish,
    Permission.NewsTaxonomyManage,
    Permission.NewsSettingsManage,
    Permission.NewsLinksManage,
    Permission.NewsPinsManage,
  ],

  owner: PERMISSION_LIST.map((permission) => permission.key).filter(
    (key) => key !== Permission.ForumContentPurge,
  ),
};

export async function seedRolePermissions(prisma: PrismaClient): Promise<void> {
  console.log('Seeding role permissions...');

  for (const [roleName, permissionKeys] of Object.entries(ROLE_PERMISSIONS)) {
    const role = await prisma.role.findUnique({
      where: {
        name: roleName,
      },
    });

    if (!role) {
      console.warn(`Role not found: ${roleName}`);
      continue;
    }

    for (const permissionKey of permissionKeys) {
      const permission = await prisma.permission.findUnique({
        where: {
          key: permissionKey,
        },
      });

      if (!permission) {
        console.warn(`Permission not found: ${permissionKey}`);
        continue;
      }

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        update: {},
        create: {
          roleId: role.id,
          permissionId: permission.id,
        },
      });
    }
  }

  console.log('Role permissions seeded');
}
