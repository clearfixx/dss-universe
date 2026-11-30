// One-off edit: show signatures, let members edit them, add the admin switch
// and the ban in the post menu. Run from the repository root.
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

edit(web + "graphql/operations/forum.graphql", [
  [
    `fragment ForumPostFields on ForumPost {
  id
`,
    `fragment ForumPostFields on ForumPost {
  id
  authorSignature
  signatureControl
`,
  ],
]);

edit(web + "features/forum/forum-post-card.tsx", [
  [
    `          {visible ? <div className="pt-1">{rating}</div> : null}`,
    `          {visible ? <ForumSignature text={post.authorSignature} /> : null}

          {visible ? <div className="pt-1">{rating}</div> : null}`,
  ],
  [
    `            canReport={`,
    `            signatureControl={post.signatureControl ?? null}
            canReport={`,
  ],
  [
    `import { ForumPostFiles }`,
    `import { ForumSignature } from "./forum-signature";
import { ForumPostFiles }`,
  ],
]);

const bar = web + "features/forum/forum-post-action-bar.tsx";
edit(bar, [
  [
    `  | "report";`,
    `  | "report"
  | "signatureBan"
  | "signatureAllow";`,
  ],
  [
    `  canReport = false,
}: {`,
    `  canReport = false,
  signatureControl = null,
}: {`,
  ],
  [
    `  /** Set when the viewer may ban this author permanently. */`,
    `  /** Set when the viewer may ban or restore the author's signature. */
  signatureControl?: "CAN_BAN" | "BANNED" | null;
  /** Set when the viewer may ban this author permanently. */`,
  ],
  [
    `    reportable ||
`,
    `    reportable ||
    signatureControl !== null ||
`,
  ],
  [
    `            {canAccept`,
    `            {signatureControl === "CAN_BAN"
              ? menuItem(
                  "signatureBan",
                  <PenOff aria-hidden="true" />,
                  "Заборонити підпис",
                  true,
                )
              : null}
            {signatureControl === "BANNED"
              ? menuItem(
                  "signatureAllow",
                  <PenLine aria-hidden="true" />,
                  "Дозволити підпис",
                )
              : null}
            {canAccept`,
  ],
  [
    `      <ForumActionDialog
        {...dialogProps("report")}`,
    `      {signatureControl && post.author ? (
        <>
          <ForumActionDialog
            {...dialogProps("signatureBan")}
            title="Заборонити підпис"
            description="Підпис автора зникне з усіх дописів, і змінити його буде не можна. Причину автор побачить у налаштуваннях."
            confirmLabel="Заборонити"
            destructive
            fields={[
              {
                name: "reason",
                label: "Причина",
                kind: "textarea",
                required: true,
              },
              {
                name: "days",
                label: "Тривалість",
                kind: "select",
                required: true,
                options: [
                  { value: "1", label: "1 день" },
                  { value: "7", label: "7 днів" },
                  { value: "30", label: "30 днів" },
                  { value: "365", label: "1 рік" },
                  { value: "0", label: "Безстроково" },
                ],
              },
            ]}
            run={(values) =>
              banSignature(post.author!.id, values.reason, values.days)
            }
          />
          <ForumActionDialog
            {...dialogProps("signatureAllow")}
            title="Дозволити підпис?"
            description="Заборону буде знято, а збережений підпис знову з’явиться під дописами."
            confirmLabel="Дозволити"
            run={() => liftSignatureBan(post.author!.id)}
          />
        </>
      ) : null}
      <ForumActionDialog
        {...dialogProps("report")}`,
  ],
  [`  Flag,\n`, `  Flag,\n  PenLine,\n  PenOff,\n`],
  [
    `import { reportForumPost }`,
    `import { banSignature, liftSignatureBan } from "./forum-signature-actions";
import { reportForumPost }`,
  ],
]);
let barText = readFileSync(bar, "utf8");
if ((barText.match(/\bPenLine,/g) ?? []).length > 1) {
  throw new Error("PenLine imported twice");
}

edit(web + "features/forum/forum-moderation.spec.tsx", [
  [
    `vi.mock("./forum-report-actions", () => ({}));`,
    `vi.mock("./forum-report-actions", () => ({}));
vi.mock("./forum-signature-actions", () => ({}));`,
  ],
]);

edit(web + "app/settings/profile/page.tsx", [
  [
    `<ProfileSettingsView settings={settings} birthday={await loadBirthday()} />`,
    `<ProfileSettingsView
        settings={settings}
        birthday={await loadBirthday()}
        signature={await loadOwnSignature()}
      />`,
  ],
  [
    `import { loadBirthday }`,
    `import { loadOwnSignature } from "@/features/forum/forum-signature-actions";
import { loadBirthday }`,
  ],
]);

edit(web + "features/settings/profile-settings-view.tsx", [
  [
    `  birthday = null,
}: {`,
    `  birthday = null,
  signature = null,
}: {`,
  ],
  [
    `  birthday?: {`,
    `  signature?: Parameters<typeof SignatureSettingsForm>[0]["initial"] | null;
  birthday?: {`,
  ],
  [
    `        {birthday ? (`,
    `        {signature ? (
          <SettingsCard
            icon={Signature}
            title="Підпис на форумі"
            description="Короткий текст під вашими дописами."
          >
            <SignatureSettingsForm initial={signature} />
          </SettingsCard>
        ) : null}

        {birthday ? (`,
  ],
  [`  Shield,\n`, `  Shield,\n  Signature,\n`],
  [
    `import { BirthdaySettingsForm } from "./birthday-settings";`,
    `import { BirthdaySettingsForm } from "./birthday-settings";
import { SignatureSettingsForm } from "./signature-settings";`,
  ],
]);

edit(web + "features/settings/profile-settings-view.spec.tsx", [
  [
    `vi.mock("./birthday-actions", () => ({ saveBirthday: vi.fn() }));`,
    `vi.mock("./birthday-actions", () => ({ saveBirthday: vi.fn() }));
vi.mock("@/features/forum/forum-signature-actions", () => ({
  saveOwnSignature: vi.fn(),
}));`,
  ],
]);

edit(web + "app/command-deck/community-hub/page.tsx", [
  [
    `        ranking={ranking}
      />`,
    `        ranking={ranking}
      />
      {!selected && signaturesEnabled !== null ? (
        <SignatureSwitch initial={signaturesEnabled} />
      ) : null}`,
  ],
  [
    `  const [data, ranking] = await Promise.all([
    loadCommunityHubAdmin(),
    loadRankingAdmin(),
  ]);`,
    `  const [data, ranking, signaturesEnabled] = await Promise.all([
    loadCommunityHubAdmin(),
    loadRankingAdmin(),
    loadSignaturesEnabled(),
  ]);`,
  ],
  [
    `import { CommunityHubSettings } from "@/features/command-deck/community-hub-settings";`,
    `import { CommunityHubSettings } from "@/features/command-deck/community-hub-settings";
import { SignatureSwitch } from "@/features/command-deck/signature-switch";
import { loadSignaturesEnabled } from "@/features/forum/forum-signature-actions";`,
  ],
]);
