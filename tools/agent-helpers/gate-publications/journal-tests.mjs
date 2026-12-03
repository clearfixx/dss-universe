// One-off: proves who sees the «Користувачі» and «Система» tabs.
import { readFileSync, writeFileSync } from "node:fs";

const url = new URL(
  "../../../apps/api/test/forum-trash.e2e-spec.ts",
  import.meta.url,
);
const raw = readFileSync(url, "utf8");
let text = raw.replaceAll("\r\n", "\n");
const marker = `  it('denies the trash to members'`;
if (!text.includes(marker)) throw new Error("marker");
text = text.replace(
  marker,
  () => `  it('shows moderation of members only with the sanctions permission', async () => {
    const owner = await admin();
    const mine = await section(owner);
    const sectionModerator = await user();
    await structure.assignModerator(
      owner,
      mine.categoryId,
      sectionModerator,
      mine.forumId,
    );
    const subject = await user();
    const banId = randomUUID();
    const event = (
      action: string,
      targetType: string,
      targetId: string,
      metadata: Record<string, string | number>,
    ) =>
      fixture.prisma.auditRecord.create({
        data: {
          action,
          actorType: 'USER',
          actorId: owner,
          targetType,
          targetId,
          metadata,
          reason: 'Rules',
          ipAddress: '203.0.113.7',
        },
      });
    await event('moderation.sanction_issued', 'User', subject, {
      kind: 'READ_ONLY',
      expiresAt: '2027-01-01T00:00:00.000Z',
    });
    await event('moderation.ban_issued', 'AccountBan', banId, {
      subjectId: subject,
    });
    await event('moderation.ban_appeal_rejected', 'BanAppeal', randomUUID(), {
      banId,
    });
    await event('forum.premoderation_set', 'Forum', mine.forumId, {
      mode: 'ALL',
      threshold: 1,
    });
    await event(
      'forum.report_settings_updated',
      'ForumReportSettings',
      'forum',
      { autoHideThreshold: 4 },
    );

    await expect(
      journal.list(sectionModerator, { ...filter, kind: 'USERS' }, 1, 20),
    ).rejects.toMatchObject({ code: 'ACCESS_DENIED' });
    const plain = await journal.list(sectionModerator, filter, 1, 50);
    expect(plain.items.some((entry) => entry.subjectId)).toBe(false);
    // A section moderator sees the section's settings, not the forum's.
    const system = await journal.list(
      sectionModerator,
      { ...filter, kind: 'SYSTEM' },
      1,
      50,
    );
    expect(system.items.map((entry) => entry.action)).toContain(
      'premoderation_set',
    );
    expect(system.items.map((entry) => entry.action)).not.toContain(
      'report_settings_updated',
    );

    const trusted = await user({
      moderatesAllCategories: true,
      canViewSanctions: true,
    });
    const people = await journal.list(
      trusted,
      { ...filter, kind: 'USERS' },
      1,
      50,
    );
    const about = people.items.filter((entry) => entry.subjectId === subject);
    expect(about.map((entry) => entry.action).sort()).toEqual([
      'ban_appeal_rejected',
      'ban_issued',
      'sanction_issued',
    ]);
    expect(
      about.find((entry) => entry.action === 'sanction_issued'),
    ).toMatchObject({
      sanctionKind: 'READ_ONLY',
      expiresAt: '2027-01-01T00:00:00.000Z',
      reason: 'Rules',
      forumId: null,
    });
    expect(JSON.stringify(people)).not.toContain('203.0.113.7');
    const wholeSystem = await journal.list(
      trusted,
      { ...filter, kind: 'SYSTEM' },
      1,
      50,
    );
    expect(
      wholeSystem.items.find(
        (entry) => entry.action === 'report_settings_updated',
      )?.change,
    ).toBe('autoHideThreshold=4');
    // A section filter leaves out events that belong to no section.
    const filtered = await journal.list(
      trusted,
      { ...filter, forumId: mine.forumId },
      1,
      50,
    );
    expect(filtered.items.every((entry) => entry.forumId === mine.forumId)).toBe(
      true,
    );
  });

${marker}`,
);
writeFileSync(url, raw.includes("\r\n") ? text.replaceAll("\n", "\r\n") : text);
console.log("journal tests added");
