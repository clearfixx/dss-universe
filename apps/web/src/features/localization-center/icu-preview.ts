import { createTranslator } from "next-intl";

/**
 * ICU preview for the editor (LOC-04G G4). Uses the same next-intl translator
 * as the runtime, with the locale of the translation being edited, so plural
 * and select rules are the locale's own. No custom ICU parser or formatter.
 */
export type IcuPreview = { ok: true; text: string } | { ok: false; reason: string };

const NUMBER_KINDS = /\{\s*([A-Za-z_]\w*)\s*,\s*(?:plural|selectordinal|number)\b/g;
const ARGUMENT = /\{\s*([A-Za-z_]\w*)\s*[,}]/g;

/** Argument names and kinds of a source message, for building sample values. */
export function sampleValuesFor(source: string): Record<string, string | number> {
  const numeric = new Set<string>();
  for (const match of source.matchAll(NUMBER_KINDS)) numeric.add(match[1] ?? "");
  const sample: Record<string, string | number> = {};
  for (const match of source.matchAll(ARGUMENT)) {
    const name = match[1] ?? "";
    if (name.length === 0 || name in sample) continue;
    sample[name] = numeric.has(name) ? 3 : "приклад";
  }
  return sample;
}

/** Renders a translation with sample values in its own locale. Never throws. */
export function previewIcu(
  locale: string,
  translation: string,
  values: Record<string, string | number>,
): IcuPreview {
  // The translator reports ICU errors through onError; they must fail the preview,
  // not appear as ordinary text.
  let failed = false;
  try {
    const t = createTranslator({
      locale,
      messages: { preview: translation },
      onError: () => {
        failed = true;
      },
      getMessageFallback: ({ key }) => key,
    }) as unknown as (key: string, values?: Record<string, string | number>) => string;
    const text = t("preview", values);
    if (failed) return { ok: false, reason: "Повідомлення містить помилку ICU." };
    return { ok: true, text };
  } catch {
    return { ok: false, reason: "Не вдалося відобразити повідомлення для цієї мови." };
  }
}
