// One-off edit: schema, wiring and honest guest counting for the community
// block. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const users = "apps/api/src/modules/users/";

edit("apps/api/prisma/schema.prisma", [
  [
    `  lastSeenAt       DateTime?

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([loginLockedUntil], map: "users_loginLockedUntil_idx")`,
    `  lastSeenAt       DateTime?

  /// Day and month only; shown in the community block with consent.
  birthDay     Int?
  birthMonth   Int?
  showBirthday Boolean @default(false)

  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([birthMonth, birthDay], map: "users_birthMonth_birthDay_idx")
  @@index([loginLockedUntil], map: "users_loginLockedUntil_idx")`,
  ],
  [
    `model UserNotificationPreferences {`,
    `/// The most visitors ever online at once.
model PresenceRecord {
  id        String   @id
  count     Int
  reachedAt DateTime

  @@map("presence_records")
}

model UserNotificationPreferences {`,
  ],
]);

edit(users + "application/services/user-presence.service.ts", [
  [
    `  async visibleStatuses(`,
    `  /** Everybody online now; crawlers are not visitors. */
  async online(): Promise<{ memberIds: string[]; guests: number }> {
    const now = Date.now();
    try {
      await Promise.all(
        [ACTIVE_USERS_KEY, ACTIVE_GUESTS_KEY].map((key) =>
          this.redis.zremrangebyscore(key, '-inf', now),
        ),
      );
      const [memberIds, guests] = await Promise.all([
        this.redis.zrangebyscore(
          ACTIVE_USERS_KEY,
          now,
          '+inf',
          'LIMIT',
          0,
          10000,
        ),
        this.redis.zcard(ACTIVE_GUESTS_KEY),
      ]);
      return { memberIds, guests };
    } catch {
      return { memberIds: [], guests: 0 };
    }
  }

  async visibleStatuses(`,
  ],
]);

// A request without the cookie may come from a server render or a script:
// it receives a cookie but is not a visitor until it presents it.
const interceptor =
  users + "presentation/interceptors/user-presence.interceptor.ts";
edit(interceptor, [
  [
    `        secure: request.secure,
      });`,
    `        secure: request.secure,
      });`,
  ],
  [
    `    return this.presence.touchAnonymous(visitorId, userAgent);
  }

  private presenceCookie(`,
    `    return existing
      ? this.presence.touchAnonymous(existing, userAgent)
      : Promise.resolve();
  }

  private presenceCookie(`,
  ],
]);

edit(users + "users.module.ts", [
  [
    `    UserPresenceService,
    UserWallService,`,
    `    UserPresenceService,
    CommunityPulseService,
    CommunityPulseResolver,
    {
      provide: COMMUNITY_PULSE_REPOSITORY,
      useClass: PrismaCommunityPulseRepository,
    },
    UserWallService,`,
  ],
  [
    `import { UserWallService } from './application/services/user-wall.service';`,
    `import { UserWallService } from './application/services/user-wall.service';
import { CommunityPulseService } from './application/services/community-pulse.service';
import { COMMUNITY_PULSE_REPOSITORY } from './domain/repositories/community-pulse.repository.interface';
import { PrismaCommunityPulseRepository } from './infrastructure/repositories/prisma-community-pulse.repository';
import { CommunityPulseResolver } from './presentation/graphql/resolvers/community-pulse.resolver';`,
  ],
]);

edit("apps/api/test/app.e2e-spec.ts", [
  [
    `    await request(app.getHttpServer())
      .post('/api/graphql')
      .set('User-Agent', 'Googlebot/2.1')
      .send({ query: '{ apiInfo { status } }' })
      .expect(200);

    const summary`,
    `    await request(app.getHttpServer())
      .post('/api/graphql')
      .set('User-Agent', 'Googlebot/2.1')
      .send({ query: '{ apiInfo { status } }' })
      .expect(200);

    // A guest counts once its browser presents the presence cookie.
    await request(app.getHttpServer())
      .post('/api/graphql')
      .set('User-Agent', 'Mozilla/5.0 DSS Guest')
      .set('Cookie', 'dss_presence=6f3f0d5e-1c7b-4a59-9a52-3d0f0f9d2c11')
      .send({ query: 'mutation { touchPresence }' })
      .expect(200);
    const pulse = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({
        query: \`{
          communityPulse {
            totalOnline onlineMembers onlineGuests
            online { username role }
            record { count reachedAt }
            newestMember { username }
            birthdays { username }
          }
        }\`,
      })
      .expect(200);
    const block = (
      pulse.body as {
        data: {
          communityPulse: {
            totalOnline: number;
            onlineGuests: number;
            record: { count: number } | null;
          };
        };
      }
    ).data.communityPulse;
    expect(block.onlineGuests).toBeGreaterThanOrEqual(1);
    expect(block.record!.count).toBeGreaterThanOrEqual(block.totalOnline);

    const birthday = (input: string) =>
      request(app.getHttpServer())
        .post('/api/graphql')
        .set('Authorization', \`Bearer \${token}\`)
        .send({
          query: \`mutation { updateBirthday(input: \${input}) { day month visible } }\`,
        })
        .expect(200);
    const refused = await birthday('{ day: 30, month: 2, visible: true }');
    expect((refused.body as { errors?: unknown[] }).errors).toBeDefined();
    const today = new Intl.DateTimeFormat('en-US', {
      timeZone: 'Europe/Kyiv',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(new Date());
    const part = (type: string) =>
      today.find((item) => item.type === type)!.value;
    await birthday(
      \`{ day: \${part('day')}, month: \${part('month')}, visible: true }\`,
    );
    const celebrated = await request(app.getHttpServer())
      .post('/api/graphql')
      .send({ query: '{ communityPulse { birthdays { username } } }' })
      .expect(200);
    expect(JSON.stringify(celebrated.body)).toContain(username);
    await birthday('{ visible: true }');

    const summary`,
  ],
]);
