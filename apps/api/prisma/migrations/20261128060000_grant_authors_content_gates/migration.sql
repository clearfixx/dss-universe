-- Every author may hide part of a post where the section allows it
-- (owner 2026-11-28). The section switch still decides where it works.
INSERT INTO "permissions" ("id", "key", "label", "description", "createdAt", "updatedAt")
VALUES (gen_random_uuid(), 'content-gates.configure', 'Configure Content Gates',
  'Allows creating reusable hidden-content access policies.', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "role_permissions" ("roleId", "permissionId", "assignedAt")
SELECT r."id", p."id", CURRENT_TIMESTAMP
FROM "roles" r
CROSS JOIN "permissions" p
WHERE r."name" IN ('user', 'contributor', 'moderator', 'admin', 'owner')
  AND p."key" = 'content-gates.configure'
ON CONFLICT ("roleId", "permissionId") DO NOTHING;
