// One-off edit: the member role now grants gate creation. Run from the root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/api/test/content-boundaries.e2e-spec.ts";
const text = readFileSync(path, "utf8");
const start = text.indexOf(
  "  it('denies gate creation without configure permission before any write'",
);
const end = text.indexOf(
  "  it('creates and evaluates through the composed capabilities",
);
if (start < 0 || end < start) throw new Error("test block not found");

const replacement = `  it('lets members create gates through their role and denies them without it', async () => {
    const role = await prisma.role.upsert({
      where: { name: 'user' },
      update: {},
      create: { name: 'user', label: 'User', isSystem: true },
    });
    const permission = await prisma.permission.upsert({
      where: { key: Permission.ContentGatesConfigure },
      update: {},
      create: {
        key: Permission.ContentGatesConfigure,
        label: 'Configure Content Gates',
      },
    });
    const grant = { roleId: role.id, permissionId: permission.id };
    await prisma.userRole.createMany({
      data: [{ userId: viewer.user.id, roleId: role.id }],
      skipDuplicates: true,
    });
    const create = () =>
      graphql(
        viewer.tokens.accessToken,
        'mutation($input: CreateContentGateInput!) { createContentGate(input:$input) { id } }',
        {
          input: {
            operator: 'ALL',
            requirements: [{ kind: 'REPUTATION', threshold: 0 }],
          },
        },
      );

    await prisma.rolePermission.deleteMany({ where: grant });
    try {
      const before = await prisma.contentGate.count();
      const denied = await create();
      expect(denied.body.data).toBeNull();
      expect(denied.body.errors).toBeDefined();
      expect(await prisma.contentGate.count()).toBe(before);
    } finally {
      await prisma.rolePermission.createMany({
        data: [grant],
        skipDuplicates: true,
      });
    }

    const allowed = await create();
    expect(allowed.body.errors).toBeUndefined();
  });

`;
writeFileSync(path, text.slice(0, start) + replacement + text.slice(end));
