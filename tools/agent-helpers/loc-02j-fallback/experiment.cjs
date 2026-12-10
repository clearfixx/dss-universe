/*
 * LOC-02J: locale-aware fallback experiment (research only, not production).
 *
 * Question: for a requested locale, walk the chain  requested -> base language
 * -> uk  and pick, per key, the first value that is ICU-valid for the current
 * Ukrainian source. Measure how often each level answers and whether invalid
 * translations are caught before they reach a rendered message.
 *
 * Run after `pnpm build` in packages/localization:
 *   node tools/agent-helpers/loc-02j-fallback/experiment.cjs
 */
const path = require('node:path');
const { validateTranslation, SYSTEM_MESSAGES_UK } = require(
  path.resolve(__dirname, '../../../packages/localization/dist/index.js'),
);

// The bundle has only two argument-free keys, so the experiment adds synthetic
// keys with ICU arguments. They exist only inside this script.
const source = {
  ...SYSTEM_MESSAGES_UK,
  'experiment.greeting': 'Привіт, {name}!',
  'experiment.count': 'Знайдено {count, plural, one {# запис} other {# записів}}',
};
const keys = Object.keys(source);

// Simulated published catalogs. Real data would come from the registry.
const published = {
  en: {
    [keys[0]]: "Hello",
    // Valid: keeps the {name} argument.
    "experiment.greeting": "Hello, {name}!",
    // Invalid: drops the plural clause the source uses.
    "experiment.count": "Found {count} items",
  },
  "en-US": {
    // Valid, overrides en.
    [keys[0]]: "Hi",
  },
};

function chainFor(locale) {
  const base = locale.split('-')[0];
  const levels = [locale];
  if (base !== locale) levels.push(base);
  if (!levels.includes('uk')) levels.push('uk');
  return levels;
}

function resolve(locale) {
  const levelCounts = {};
  const rejected = [];
  const values = {};
  for (const key of keys) {
    for (const level of chainFor(locale)) {
      const candidate =
        level === 'uk' ? source[key] : (published[level] ?? {})[key];
      if (candidate === undefined) continue;
      if (level !== 'uk') {
        const check = validateTranslation(source[key], candidate);
        if (!check.ok) {
          rejected.push({ key, level, reason: check.reason });
          continue;
        }
      }
      values[key] = candidate;
      levelCounts[level] = (levelCounts[level] ?? 0) + 1;
      break;
    }
  }
  return { levelCounts, rejected, total: keys.length, resolved: Object.keys(values).length };
}

const report = {};
for (const locale of ['en-US', 'en', 'uk']) {
  report[locale] = resolve(locale);
}
console.log(JSON.stringify(report, null, 2));
