/**
 * ===============================================================
 * 🚀 DSS Universe
 * ---------------------------------------------------------------
 * 📦 Module: Web Localization
 * 📄 File: apps/web/src/i18n/icu.ts
 *
 * 🎯 Purpose:
 * Validates a translation against its source message using the
 * ICU MessageFormat parser (no custom grammar).
 *
 * 🧠 Responsibilities:
 * • rejects invalid ICU syntax in source or translation;
 * • requires the same argument names and argument kinds as the source;
 * • rejects unexpected arguments and any markup (rich-text tags);
 * • does not require identical plural categories across languages.
 *
 * ⚠️ Important:
 * Plural categories differ between languages (e.g. uk has one/few/many),
 * so only the presence of `other` is enforced by the parser.
 *
 * 🚀 Build. Share. Grow.
 * ===============================================================
 */
import {
  isDateElement,
  isNumberElement,
  isPluralElement,
  isSelectElement,
  isTagElement,
  isTimeElement,
  isArgumentElement,
  parse,
  type MessageFormatElement,
} from "@formatjs/icu-messageformat-parser";

export type ValidationResult = { ok: true } | { ok: false; reason: string };

type ArgumentKind =
  | "simple"
  | "number"
  | "date"
  | "time"
  | "select"
  | "plural"
  | "selectordinal";

export const MAX_TRANSLATION_LENGTH = 2000;

/** Upper bound for a Ukrainian source message, shared by every layer. */
export const MAX_SOURCE_LENGTH = 2000;

const PARSE_OPTIONS = {
  ignoreTag: false,
  requiresOtherClause: true,
  captureLocation: false,
} as const;

type Collected = {
  kinds: Map<string, ArgumentKind>;
  problems: string[];
};

function record(collected: Collected, name: string, kind: ArgumentKind) {
  const existing = collected.kinds.get(name);
  if (existing === undefined) {
    collected.kinds.set(name, kind);
  } else if (existing !== kind) {
    collected.problems.push(
      `argument "${name}" is used as both ${existing} and ${kind}`,
    );
  }
}

function walk(elements: readonly MessageFormatElement[], collected: Collected) {
  for (const element of elements) {
    if (isTagElement(element)) {
      collected.problems.push(`markup "<${element.value}>" is not allowed`);
      walk(element.children, collected);
    } else if (isPluralElement(element)) {
      record(
        collected,
        element.value,
        element.pluralType === "ordinal" ? "selectordinal" : "plural",
      );
      for (const option of Object.values(element.options)) {
        walk(option.value, collected);
      }
    } else if (isSelectElement(element)) {
      record(collected, element.value, "select");
      for (const option of Object.values(element.options)) {
        walk(option.value, collected);
      }
    } else if (isNumberElement(element)) {
      record(collected, element.value, "number");
    } else if (isDateElement(element)) {
      record(collected, element.value, "date");
    } else if (isTimeElement(element)) {
      record(collected, element.value, "time");
    } else if (isArgumentElement(element)) {
      record(collected, element.value, "simple");
    }
  }
}

function analyze(text: string): {
  kinds: Map<string, ArgumentKind>;
  problems: string[];
} {
  const elements = parse(text, PARSE_OPTIONS);
  const collected: Collected = { kinds: new Map(), problems: [] };
  walk(elements, collected);
  return { kinds: collected.kinds, problems: collected.problems };
}

/** Checks that a source (system) message is valid ICU without markup. */
export function validateSourceMessage(source: string): ValidationResult {
  if (source.trim().length === 0) {
    return { ok: false, reason: "source must not be blank" };
  }
  if (source.length > MAX_SOURCE_LENGTH) {
    return { ok: false, reason: "source is too long" };
  }
  try {
    const { problems } = analyze(source);
    return problems.length === 0
      ? { ok: true }
      : { ok: false, reason: problems[0] };
  } catch (error) {
    return { ok: false, reason: `invalid ICU: ${errorMessage(error)}` };
  }
}

/**
 * Checks that a translation is valid ICU and uses exactly the arguments
 * of the source message with compatible kinds.
 */
export function validateTranslation(
  source: string,
  translation: string,
): ValidationResult {
  if (translation.length > MAX_TRANSLATION_LENGTH) {
    return { ok: false, reason: "translation is too long" };
  }

  const sourceAnalysis = safeAnalyze(source);
  if (!sourceAnalysis.ok) {
    return { ok: false, reason: `source ${sourceAnalysis.reason}` };
  }
  if (sourceAnalysis.problems.length > 0) {
    return { ok: false, reason: `source ${sourceAnalysis.problems[0]}` };
  }

  const translationAnalysis = safeAnalyze(translation);
  if (!translationAnalysis.ok) {
    return { ok: false, reason: translationAnalysis.reason };
  }

  if (translationAnalysis.problems.length > 0) {
    return { ok: false, reason: translationAnalysis.problems[0] };
  }

  const expected = sourceAnalysis.kinds;
  const actual = translationAnalysis.kinds;

  for (const [name, kind] of expected) {
    const found = actual.get(name);
    if (found === undefined) {
      return { ok: false, reason: `missing argument "${name}"` };
    }
    if (found !== kind) {
      return {
        ok: false,
        reason: `argument "${name}" must be ${kind}, found ${found}`,
      };
    }
  }

  for (const name of actual.keys()) {
    if (!expected.has(name)) {
      return { ok: false, reason: `unexpected argument "${name}"` };
    }
  }

  return { ok: true };
}

type SafeAnalysis =
  | { ok: true; kinds: Map<string, ArgumentKind>; problems: string[] }
  | { ok: false; reason: string };

function safeAnalyze(text: string): SafeAnalysis {
  try {
    return { ok: true, ...analyze(text) };
  } catch (error) {
    return { ok: false, reason: `invalid ICU: ${errorMessage(error)}` };
  }
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "unknown parse error";
}
