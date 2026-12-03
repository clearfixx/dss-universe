/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Newsroom
 * 📄 File: apps/web/src/features/newsroom/news-tags.ts
 *
 * 🎯 Purpose:
 * Parses the editor's tag field and suggests tags from a News text.
 *
 * ⚠️ Important:
 * The API enforces the real limits (10 tags, 40 characters each); the
 * constants here only keep the form honest before a request is sent.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

export const NEWS_TAG_LIMIT = 10;
const SUGGESTION_LIMIT = 5;
const MIN_WORD_LENGTH = 4;

/** Common words that make poor tags, in Ukrainian and English. */
const STOP_WORDS = new Set([
  "який", "яка", "які", "було", "були", "буде", "може", "також", "тому",
  "цей", "ця", "це", "ці", "того", "цього", "після", "перед", "під",
  "about", "that", "this", "with", "from", "have", "were", "their",
  "will", "would", "there", "which", "while", "than", "into", "also",
]);

/** Comma-separated input to a clean, bounded list of tag names. */
export function parseTagInput(value: string): string[] {
  const seen = new Set<string>();
  const tags: string[] = [];
  for (const part of value.split(",")) {
    const name = part.replace(/\s+/g, " ").trim();
    const key = name.toLocaleLowerCase("uk-UA");
    if (!name || seen.has(key)) continue;
    seen.add(key);
    tags.push(name);
    if (tags.length === NEWS_TAG_LIMIT) break;
  }
  return tags;
}

/** The most frequent meaningful words of a text, as tag candidates. */
export function suggestNewsTags(text: string): string[] {
  const counts = new Map<string, number>();
  const words = text.toLocaleLowerCase("uk-UA").match(/[\p{L}]+/gu) ?? [];
  for (const word of words) {
    if (word.length < MIN_WORD_LENGTH || STOP_WORDS.has(word)) continue;
    counts.set(word, (counts.get(word) ?? 0) + 1);
  }
  return [...counts.entries()]
    .sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0]))
    .slice(0, SUGGESTION_LIMIT)
    .map(([word]) => word);
}
