// One-off edit: precise types for the quick settings plan. Run from the root.
import { readFileSync, writeFileSync } from "node:fs";

const path = "apps/web/src/features/command-deck/quick-settings-model.ts";
let text = readFileSync(path, "utf8").replace(/\r\n/g, "\n");
function swap(from, to) {
  if (!text.includes(from)) throw new Error(`missing ${from}`);
  text = text.replace(from, () => to);
}
swap(
  "type CategoryRow = ForumCategoryInput & { id: string };",
  `type CategoryRow = Omit<ForumCategoryInput, "audienceKeys"> & {
  id: string;
  audienceKeys?: readonly string[] | null;
};`,
);
swap(
  "  audienceKeys: row.audienceKeys,\n});",
  "  audienceKeys: [...(row.audienceKeys ?? [])],\n});",
);
swap(
  `export function planQuickSave(`,
  `export type QuickPlan = {
  categories: NonNullable<SaveForumSettingsInput["categories"]>;
  forums: NonNullable<SaveForumSettingsInput["forums"]>;
};

export function planQuickSave(`,
);
swap("): SaveForumSettingsInput | null {", "): QuickPlan | null {");
writeFileSync(path, text);
