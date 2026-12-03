/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Helper: users.accounts.manage permission rollout
 * 📄 File: tools/agent-helpers/users-accounts-permission/seed-account-permissions.ts
 *
 * 🎯 Purpose:
 * Seeds only the permissions, roles and role-permission links. Unlike the full
 * `prisma db seed`, it does NOT touch users, so it never resets the admin
 * password or username.
 *
 * ⚠️ Important:
 * Run from apps/api with DATABASE_URL set. Idempotent (upserts).
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { seedPermissions } from '../../../apps/api/prisma/seed/permissions.seed';
import { seedRoles } from '../../../apps/api/prisma/seed/roles.seed';
import { seedRolePermissions } from '../../../apps/api/prisma/seed/role-permissions.seed';

async function main() {
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
  });
  try {
    await seedPermissions(prisma);
    await seedRoles(prisma);
    await seedRolePermissions(prisma);
    console.log('Done: permissions and role links are up to date.');
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
