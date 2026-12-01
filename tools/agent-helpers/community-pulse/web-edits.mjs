// One-off edit: show the members block, signal presence and add the birthday
// setting. Run from the repository root.
import { readFileSync, writeFileSync } from "node:fs";

function edit(path, pairs) {
  let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
  for (const [from, to] of pairs) {
    if (!text.includes(from)) throw new Error(`${path}: missing ${from}`);
    text = text.replace(from, () => to);
  }
  writeFileSync(path, text);
}
const web = "apps/web/src/";

edit(web + "app/layout.tsx", [
  [
    `        <AppProviders>{children}</AppProviders>`,
    `        <AppProviders>{children}</AppProviders>
        <PresenceBeacon />`,
  ],
  [
    `import { siteConfig } from "@/config/site.config";`,
    `import { siteConfig } from "@/config/site.config";
import { PresenceBeacon } from "@/features/presence/presence-beacon";`,
  ],
]);

const data = web + "features/forum/forum-data.ts";
let text = readFileSync(data, "utf8").replace(/\r\n/g, "\n");
text = text.replace(
  '} from "@/gql/graphql";',
  '  CommunityPulseDocument,\n} from "@/gql/graphql";',
);
text += `
/** The members block; the page renders without it when unavailable. */
export async function loadCommunityPulse() {
  return orNull(async () => {
    const result = await getClient().query({
      query: CommunityPulseDocument,
      context: await authContext(),
      fetchPolicy: "no-cache",
    });
    return result.data?.communityPulse ?? null;
  });
}
`;
writeFileSync(data, text);

const hub = web + "app/community/(hub)/page.tsx";
edit(hub, [
  [
    `  const [hub, categories, subscribed, sections, weeklyTop, moderation] =
    await Promise.all([`,
    `  const [hub, categories, subscribed, sections, weeklyTop, moderation, pulse] =
    await Promise.all([`,
  ],
  [
    `      viewer ? loadForumModerationOverview() : null,
    ]);`,
    `      viewer ? loadForumModerationOverview() : null,
      loadCommunityPulse(),
    ]);`,
  ],
  [
    `                  stacked
                />
              </Panel>
            </div>
          </div>`,
    `                  stacked
                />
              </Panel>
            </div>
            {pulse ? <ForumCommunityPulse pulse={pulse} /> : null}
          </div>`,
  ],
  [
    `  loadForumModerationOverview,`,
    `  loadForumModerationOverview,
  loadCommunityPulse,`,
  ],
  [
    `import { ForumAvatar } from "@/features/forum/forum-avatar";`,
    `import { ForumAvatar } from "@/features/forum/forum-avatar";
import { ForumCommunityPulse } from "@/features/forum/forum-community-pulse";`,
  ],
]);

edit(web + "app/settings/profile/page.tsx", [
  [
    `<ProfileSettingsView settings={settings} />`,
    `<ProfileSettingsView settings={settings} birthday={await loadBirthday()} />`,
  ],
  [
    `import { ProfileSettingsView } from "@/features/settings/profile-settings-view";`,
    `import { loadBirthday } from "@/features/settings/birthday-actions";
import { ProfileSettingsView } from "@/features/settings/profile-settings-view";`,
  ],
]);

const view = web + "features/settings/profile-settings-view.tsx";
edit(view, [
  [
    `export function ProfileSettingsView({ settings }: { settings: Settings }) {`,
    `export function ProfileSettingsView({
  settings,
  birthday = null,
}: {
  settings: Settings;
  birthday?: {
    day: number | null;
    month: number | null;
    visible: boolean;
  } | null;
}) {`,
  ],
  [
    `        <SettingsCard
          icon={Bell}
          title="Сповіщення"`,
    `        {birthday ? (
          <SettingsCard
            icon={Cake}
            title="День народження"
            description="Лише день і місяць; іншим видно тільки з вашою згодою."
          >
            <BirthdaySettingsForm initial={birthday} />
          </SettingsCard>
        ) : null}

        <SettingsCard
          icon={Bell}
          title="Сповіщення"`,
  ],
  [`  Bell,\n`, `  Bell,\n  Cake,\n`],
  [
    `import { TwoFactorSettings } from "./two-factor-settings";`,
    `import { BirthdaySettingsForm } from "./birthday-settings";
import { TwoFactorSettings } from "./two-factor-settings";`,
  ],
]);
