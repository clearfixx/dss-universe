/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Newsroom
 * 📄 File: apps/web/src/features/newsroom/news-slug.ts
 *
 * 🎯 Purpose:
 * Builds a URL slug from a News title, including Ukrainian letters.
 *
 * ⚠️ Important:
 * The API accepts only lowercase latin letters, digits and single hyphens
 * (SLUG_PATTERN in news.service.ts). The output always matches that shape.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */

const TRANSLITERATION: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "h",
  ґ: "g",
  д: "d",
  е: "e",
  є: "ye",
  ж: "zh",
  з: "z",
  и: "y",
  і: "i",
  ї: "yi",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "kh",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "shch",
  ь: "",
  ю: "yu",
  я: "ya",
  ъ: "",
  ы: "y",
  э: "e",
  ё: "yo",
};

const MAX_SLUG_LENGTH = 80;

export function slugifyNewsTitle(title: string): string {
  const transliterated = Array.from(title.toLowerCase())
    .map((char) => TRANSLITERATION[char] ?? char)
    .join("");
  return transliterated
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_SLUG_LENGTH)
    .replace(/-+$/g, "");
}
