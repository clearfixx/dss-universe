// One-off edit: schema, wiring and e2e coverage for forum signatures.
// Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const forum = "apps/api/src/modules/forum/";

edit("apps/api/prisma/schema.prisma", [
  [
    `  forumPostReports        ForumPostReport[]            @relation("ForumPostReporter")\n`,
    `  forumPostReports        ForumPostReport[]            @relation("ForumPostReporter")
  forumSignature          ForumSignature?
  forumSignatureBans      ForumSignatureBan[]\n`,
  ],
  [
    `model ForumPostNetwork {`,
    `model ForumSignature {
  userId    String   @id
  text      String
  updatedAt DateTime @default(now())

  user User @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@map("forum_signatures")
}

/// The platform switch; no row means signatures are allowed.
model ForumSignatureSettings {
  id          String   @id
  enabled     Boolean
  updatedById String
  updatedAt   DateTime @default(now())

  @@map("forum_signature_settings")
}

/// A ban of one member's signature; no end date means until lifted.
model ForumSignatureBan {
  id          String    @id @default(uuid())
  userId      String
  reason      String
  issuedById  String
  issuedAt    DateTime  @default(now())
  expiresAt   DateTime?
  revokedAt   DateTime?
  revokedById String?

  user User @relation(fields: [userId], references: [id], onDelete: Restrict)

  @@index([userId, revokedAt])
  @@map("forum_signature_bans")
}

model ForumPostNetwork {`,
  ],
]);

edit(forum + "forum.module.ts", [
  [
    `    ForumReportsResolver,`,
    `    ForumReportsResolver,
    ForumSignaturesService,
    ForumSignaturesResolver,`,
  ],
  [
    `import { ForumReportsResolver } from './presentation/forum-reports.resolver';`,
    `import { ForumReportsResolver } from './presentation/forum-reports.resolver';
import { ForumSignaturesService } from './infrastructure/prisma-forum-signatures';
import { ForumSignaturesResolver } from './presentation/forum-signatures.resolver';`,
  ],
]);

edit("apps/api/test/forum-admin-settings.e2e-spec.ts", [
  [
    `  let reports: ForumReportsService;\n`,
    `  let reports: ForumReportsService;\n  let signatures: ForumSignaturesService;\n`,
  ],
  [
    `    reports = new ForumReportsService(fixture.prisma, audit, viewers, topics);\n`,
    `    reports = new ForumReportsService(fixture.prisma, audit, viewers, topics);
    signatures = new ForumSignaturesService(fixture.prisma, audit, viewers);\n`,
  ],
  [
    `import { PrismaForumSearch }`,
    `import { ForumSignaturesService } from '@api/modules/forum/infrastructure/prisma-forum-signatures';
import { PrismaForumSearch }`,
  ],
  [
    "  it('keeps unlisted sections out of lists",
    `  it('hides a banned or switched-off signature without losing it', async () => {
    const admin = await user({ seesAllCategories: true });
    const supermoderator = await user({ moderatesAllCategories: true });
    const writer = await user();
    const shown = async () =>
      (await signatures.visible([writer])).get(writer) ?? null;

    await expect(
      signatures.save(writer, 'a\\nb\\nc\\nd'),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await expect(
      signatures.save(writer, 'x'.repeat(201)),
    ).rejects.toMatchObject({ code: 'INVALID_INPUT' });
    await signatures.save(writer, '  Build.\\u202E \\n\\n Share.  ');
    await expect(shown()).resolves.toBe('Build.\\nShare.');

    // A plain member decides nothing; staff of higher rank is protected.
    await expect(
      signatures.banSignature(await user(), writer, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      signatures.banSignature(supermoderator, admin, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await expect(
      signatures.banSignature(admin, admin, 'spam', null),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });

    await signatures.banSignature(supermoderator, writer, 'spam link', null);
    await expect(shown()).resolves.toBeNull();
    await expect(signatures.save(writer, 'again')).rejects.toMatchObject({
      code: 'ACCESS_DENIED',
    });
    await expect(signatures.own(writer)).resolves.toMatchObject({
      text: 'Build.\\nShare.',
      ban: { reason: 'spam link', expiresAt: null },
    });
    await expect(
      signatures.banSignature(admin, writer, 'twice', null),
    ).rejects.toMatchObject({ code: 'CONFLICT' });
    await expect(
      signatures.controls(admin, [writer, admin]),
    ).resolves.toEqual(new Map([[writer, 'BANNED']]));
    await signatures.liftBan(admin, writer);
    await expect(shown()).resolves.toBe('Build.\\nShare.');

    // A ban with an end date stops by itself.
    const soon = new Date(Date.now() + 60_000);
    await signatures.banSignature(admin, writer, 'short', soon);
    await expect(
      signatures.visible([writer], new Date(soon.getTime() + 1)),
    ).resolves.toEqual(new Map([[writer, 'Build.\\nShare.']]));
    await signatures.liftBan(admin, writer);

    await expect(
      signatures.setEnabled(supermoderator, false),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    await signatures.setEnabled(admin, false);
    await expect(shown()).resolves.toBeNull();
    await signatures.setEnabled(admin, true);
    await expect(shown()).resolves.toBe('Build.\\nShare.');
  });

  it('keeps unlisted sections out of lists`,
  ],
]);
