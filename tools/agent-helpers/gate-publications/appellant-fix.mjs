// One-off: a member who appeals is not one of the moderators.
import { readFileSync, writeFileSync } from "node:fs";
const edit = (path, from, to) => {
  const url = new URL("../../../" + path, import.meta.url);
  const raw = readFileSync(url, "utf8");
  const text = raw.replaceAll("\r\n", "\n");
  if (!text.includes(from)) throw new Error(path + ": " + from);
  const next = text.replace(from, () => to);
  writeFileSync(url, raw.includes("\r\n") ? next.replaceAll("\n", "\r\n") : next);
};
edit("apps/api/src/modules/forum/infrastructure/prisma-forum-journal.ts",
  `          AND a."action" <> \${AUTO_HIDDEN} AND a."actorId" IS NOT NULL`,
  `          AND a."action" <> \${AUTO_HIDDEN} AND a."actorId" IS NOT NULL
          -- Whoever appeals a ban is the banned member, not a moderator.
          AND a."action" <> 'moderation.ban_appeal_submitted'`);
edit("apps/api/test/forum-trash.e2e-spec.ts",
  `    expect(JSON.stringify(people)).not.toContain('203.0.113.7');`,
  `    expect(JSON.stringify(people)).not.toContain('203.0.113.7');
    const appellant = await user();
    await fixture.prisma.auditRecord.create({
      data: {
        action: 'moderation.ban_appeal_submitted',
        actorType: 'USER',
        actorId: appellant,
        targetType: 'BanAppeal',
        targetId: randomUUID(),
        metadata: { banId },
      },
    });
    expect((await journal.summary(trusted)).moderatorIds).not.toContain(
      appellant,
    );`);
console.log("ok");
